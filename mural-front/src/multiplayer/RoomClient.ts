import { PartySocket } from 'partysocket';
import {
    type Canvas,
    clientMsg,
    LIMITS,
    parseJson,
    serverMessageSchema,
    type ClientMessage,
    type RoomCode,
    type ServerMessage,
    type ServerMessageOf,
    type Tool,
} from '@mural/shared';
import { Emitter } from '@/utils/emitter';
import { throttle } from '@/utils/throttle';
import { randomId } from '@/utils/id';
import { PARTY_NAME, realtimeHost } from './config';

/** Server messages about strokes and connections, handled together by the scene. */
export type InkMessage = Extract<
    ServerMessage,
    {
        type:
            | 'drawing:started'
            | 'drawing:updated'
            | 'drawing:committed'
            | 'drawing:discarded'
            | 'drawing:removed'
            | 'connection:created'
            | 'connection:removed'
            | 'sticker:updated'
            | 'sticker:removed';
    }
>;

export type ConnectionStatus =
    'connecting' | 'open' | 'reconnecting' | 'not_found' | 'full' | 'closed';

export interface RoomClientEvents {
    status: ConnectionStatus;
    state: ServerMessageOf<'room:state'>;
    presence: ServerMessageOf<'room:presence'>;
    card: ServerMessageOf<'card:updated'>;
    batch: ServerMessageOf<'batch:released'>;
    ink: InkMessage;
    cursor: ServerMessageOf<'player:cursor'>;
    error: ServerMessageOf<'error'>;
    canvas: ServerMessageOf<'canvas:updated'>;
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

    readonly sendStickerDrag = throttle((stickerId: string, x: number, y: number) => {
        this.send(clientMsg({ type: 'sticker:move', stickerId, x, y, final: false }));
    }, SEND_INTERVAL_MS);

    readonly sendCursor = throttle((x: number, y: number) => {
        this.send(clientMsg({ type: 'player:cursor', x, y }));
    }, SEND_INTERVAL_MS);

    /** Points of the stroke being drawn, waiting for the next flush. */
    private pendingStroke: { id: string; points: number[] } | null = null;
    private readonly flushStrokeThrottled = throttle(() => this.flushStroke(), SEND_INTERVAL_MS);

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

    flipCard(cardId: string): void {
        this.send(clientMsg({ type: 'card:flip', cardId }));
    }

    scaleCard(cardId: string, scale: number): void {
        this.send(clientMsg({ type: 'card:scale', cardId, scale }));
    }

    rotateCard(cardId: string, rotation: number): void {
        this.send(clientMsg({ type: 'card:rotate', cardId, rotation }));
    }

    addSticker(
        stickerId: string,
        kind: string,
        x: number,
        y: number,
        scale: number,
        rotation = 0,
        note?: { text: string; color: string },
    ): void {
        this.send(
            clientMsg({ type: 'sticker:add', stickerId, kind, x, y, scale, rotation, ...note }),
        );
    }

    setStickerText(stickerId: string, text: string): void {
        this.send(clientMsg({ type: 'sticker:text', stickerId, text }));
    }

    setCanvas(canvas: Canvas): void {
        this.send(clientMsg({ type: 'canvas:set', canvas }));
    }

    transformSticker(stickerId: string, scale: number, rotation: number): void {
        this.send(clientMsg({ type: 'sticker:transform', stickerId, scale, rotation }));
    }

    moveSticker(stickerId: string, x: number, y: number, final: boolean): void {
        if (!final) return this.sendStickerDrag(stickerId, x, y);
        this.sendStickerDrag.cancel(); // a late live move must not land after the drop
        this.send(clientMsg({ type: 'sticker:move', stickerId, x, y, final: true }));
    }

    removeSticker(stickerId: string): void {
        this.send(clientMsg({ type: 'sticker:remove', stickerId }));
    }

    startStroke(strokeId: string, tool: Tool, color: string, x: number, y: number, size = 1): void {
        this.flushStroke();
        this.pendingStroke = { id: strokeId, points: [] };
        this.send(clientMsg({ type: 'drawing:start', strokeId, tool, color, size, x, y }));
    }

    /** Buffers points and sends them at most ~20 times per second, in chunks. */
    addStrokePoints(strokeId: string, points: number[]): void {
        if (this.pendingStroke?.id !== strokeId) return;
        this.pendingStroke.points.push(...points);
        this.flushStrokeThrottled();
    }

    endStroke(strokeId: string): void {
        this.flushStrokeThrottled.cancel();
        this.flushStroke();
        this.pendingStroke = null;
        this.send(clientMsg({ type: 'drawing:end', strokeId }));
    }

    removeStroke(strokeId: string): void {
        this.send(clientMsg({ type: 'drawing:remove', strokeId }));
    }

    removeConnection(connectionId: string): void {
        this.send(clientMsg({ type: 'connection:remove', connectionId }));
    }

    private flushStroke(): void {
        const pending = this.pendingStroke;
        if (!pending || pending.points.length === 0) return;
        const chunk = LIMITS.maxPointsPerMessage * 2;
        for (let i = 0; i < pending.points.length; i += chunk) {
            this.send(
                clientMsg({
                    type: 'drawing:update',
                    strokeId: pending.id,
                    points: pending.points.slice(i, i + chunk),
                }),
            );
        }
        pending.points = [];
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
        this.sendStickerDrag.cancel();
        this.flushStrokeThrottled.cancel();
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
            case 'canvas:updated':
                return this.emit('canvas', m);
            default:
                return this.emit('ink', m);
        }
    };
}
