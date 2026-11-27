import { PartySocket } from 'partysocket';
import {
    clientMsg,
    parseJson,
    serverMessageSchema,
    type ClientMessage,
    type RoomCode,
    type ServerMessageOf,
} from '@mural/shared';
import { Emitter } from '@/utils/emitter';
import { throttle } from '@/utils/throttle';
import { randomId } from '@/utils/id';
import { PARTY_NAME, realtimeHost } from './config';

export type ConnectionStatus =
    'connecting' | 'open' | 'reconnecting' | 'not_found' | 'full' | 'closed';

export interface RoomClientEvents {
    status: ConnectionStatus;
    state: ServerMessageOf<'room:state'>;
    presence: ServerMessageOf<'room:presence'>;
    card: ServerMessageOf<'card:updated'>;
    batch: ServerMessageOf<'batch:released'>;
    cursor: ServerMessageOf<'player:cursor'>;
    error: ServerMessageOf<'error'>;
}

/** Must match CLOSE in mural-back/src/room/MuralRoom.ts. */
const TERMINAL_CLOSE: Record<number, ConnectionStatus> = {
    4404: 'not_found',
    4429: 'full',
};

const SEND_INTERVAL_MS = 50; // ≈20 Hz for drag and cursor streams

export interface RoomClientOptions {
    code: RoomCode;
    name: string;
    color: string;
    /** Present only for the room creator; the server decides the role. */
    facilitatorKey?: string;
}

/**
 * Network side of a room: owns the PartySocket, validates every inbound message with Zod
 * and exposes typed events. The connection id is fixed per client instance, so a
 * reconnect is recognised by the server as the same participant.
 */
export class RoomClient extends Emitter<RoomClientEvents> {
    readonly id = randomId('p_');
    private readonly socket: PartySocket;
    private identity: { name: string; color: string };
    private readonly facilitatorKey: string | undefined;
    private hasConnected = false;
    private status: ConnectionStatus = 'connecting';

    readonly sendCardMove = throttle((cardId: string, x: number, y: number) => {
        this.send(clientMsg({ type: 'card:move', cardId, x, y }));
    }, SEND_INTERVAL_MS);

    readonly sendCursor = throttle((x: number, y: number) => {
        this.send(clientMsg({ type: 'player:cursor', x, y }));
    }, SEND_INTERVAL_MS);

    constructor(options: RoomClientOptions) {
        super();
        this.identity = { name: options.name, color: options.color };
        this.facilitatorKey = options.facilitatorKey;
        this.socket = new PartySocket({
            host: realtimeHost(),
            party: PARTY_NAME,
            room: options.code,
            id: this.id,
            maxRetries: Infinity,
        });
        this.socket.addEventListener('open', this.onOpen);
        this.socket.addEventListener('message', this.onMessage);
        this.socket.addEventListener('close', this.onClose);
    }

    get currentStatus(): ConnectionStatus {
        return this.status;
    }

    grabCard(cardId: string): void {
        this.send(clientMsg({ type: 'card:grab', cardId }));
    }

    releaseCard(cardId: string, x: number, y: number, rotation: number): void {
        this.sendCardMove.cancel(); // a late move would arrive after the lock is gone
        this.send(clientMsg({ type: 'card:release', cardId, x, y, rotation }));
    }

    releaseBatch(batch: number): void {
        this.send(clientMsg({ type: 'batch:release', batch }));
    }

    updateIdentity(name: string, color: string): void {
        this.identity = { name, color };
        this.sendHello();
    }

    private sendHello(): void {
        this.send(
            clientMsg({
                type: 'room:hello',
                ...this.identity,
                ...(this.facilitatorKey ? { facilitatorKey: this.facilitatorKey } : {}),
            }),
        );
    }

    close(): void {
        this.sendCardMove.cancel();
        this.sendCursor.cancel();
        this.socket.removeEventListener('open', this.onOpen);
        this.socket.removeEventListener('message', this.onMessage);
        this.socket.removeEventListener('close', this.onClose);
        this.socket.close();
        this.setStatus('closed');
        this.clear();
    }

    private send(message: ClientMessage): void {
        if (this.socket.readyState === WebSocket.OPEN) {
            this.socket.send(JSON.stringify(message));
        }
    }

    private setStatus(status: ConnectionStatus): void {
        if (this.status === status) return;
        this.status = status;
        this.emit('status', status);
    }

    private readonly onOpen = (): void => {
        this.hasConnected = true;
        this.sendHello();
        this.setStatus('open');
    };

    private readonly onClose = (event: CloseEvent): void => {
        const terminal = TERMINAL_CLOSE[event.code];
        if (terminal) {
            this.socket.close(); // stop PartySocket from retrying
            this.setStatus(terminal);
            return;
        }
        this.setStatus(this.hasConnected ? 'reconnecting' : 'connecting');
    };

    private readonly onMessage = (event: MessageEvent): void => {
        if (typeof event.data !== 'string') return;
        const parsed = serverMessageSchema.safeParse(parseJson(event.data));
        if (!parsed.success) {
            console.warn('[room] dropped invalid server message', parsed.error.issues);
            return;
        }
        const m = parsed.data;
        switch (m.type) {
            case 'room:state':
                return this.emit('state', m);
            case 'room:presence':
                return this.emit('presence', m);
            case 'card:updated':
                return this.emit('card', m);
            case 'batch:released':
                return this.emit('batch', m);
            case 'player:cursor':
                return this.emit('cursor', m);
            case 'error':
                return this.emit('error', m);
        }
    };
}
