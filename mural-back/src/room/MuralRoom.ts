import { Server, type Connection, type WSMessage } from 'partyserver';
import {
    clientMessageSchema,
    DEMO_TEMPLATE,
    LIMITS,
    parseJson,
    type CardState,
    type ClientMessage,
    type ErrorCode,
    type Participant,
    type ServerMessage,
} from '@mural/shared';
import { RoomState } from './room-state';
import { TokenBucket } from './rate-limit';

/** Close codes the client understands (4000–4999 are application-defined). */
export const CLOSE = {
    roomNotFound: 4404,
    roomFull: 4429,
    replaced: 4409,
} as const;

interface ConnState {
    participant: Participant | null;
}

const PERSIST_DEBOUNCE_MS = 1000;
const STORAGE_KEYS = { created: 'created', cards: 'cards' } as const;

/**
 * One Durable Object per session room. Authoritative for card placement and locks.
 * Hibernation is off in this phase: in-memory state lives as long as the DO; card
 * placement is persisted to DO storage and restored in onStart.
 */
export class MuralRoom extends Server<Cloudflare.Env> {
    static override options = { hibernate: false };

    private room!: RoomState;
    private created = false;
    private persistTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly buckets = new WeakMap<Connection, TokenBucket>();

    override async onStart(): Promise<void> {
        this.created = (await this.ctx.storage.get<boolean>(STORAGE_KEYS.created)) ?? false;
        const saved = await this.ctx.storage.get<CardState[]>(STORAGE_KEYS.cards);
        this.room = saved ? RoomState.fromSnapshot(saved) : RoomState.fromTemplate(DEMO_TEMPLATE);
    }

    /** Internal HTTP API used by the Worker entry: POST creates the room, GET checks it. */
    override async onRequest(request: Request): Promise<Response> {
        if (request.method === 'POST') {
            if (this.created) return new Response('exists', { status: 409 });
            this.created = true;
            await this.ctx.storage.put(STORAGE_KEYS.created, true);
            return new Response('created', { status: 201 });
        }
        if (request.method === 'GET') {
            return new Response(null, { status: this.created ? 204 : 404 });
        }
        return new Response('method not allowed', { status: 405 });
    }

    override onConnect(connection: Connection<ConnState>): void {
        if (!this.created) {
            connection.close(CLOSE.roomNotFound, 'room_not_found');
            return;
        }

        // A reconnecting client keeps its id; drop any half-open socket with the same id.
        for (const other of this.getConnections<ConnState>()) {
            if (other !== connection && other.id === connection.id) {
                other.close(CLOSE.replaced, 'replaced');
            }
        }

        if (this.uniqueIds().size > LIMITS.maxParticipants) {
            connection.close(CLOSE.roomFull, 'room_full');
            return;
        }

        connection.setState({ participant: null });
        this.buckets.set(connection, new TokenBucket(80, 50));
        this.send(connection, {
            v: 1,
            type: 'room:state',
            seq: this.room.seq,
            selfId: connection.id,
            cards: this.room.snapshot(),
            participants: this.participants(),
        });
    }

    override onMessage(connection: Connection<ConnState>, raw: WSMessage): void {
        if (typeof raw !== 'string') return this.reject(connection, 'bad_message');
        if (raw.length > LIMITS.maxMessageBytes) return this.reject(connection, 'too_large');
        if (!this.buckets.get(connection)?.take()) return this.reject(connection, 'rate_limited');

        const parsed = clientMessageSchema.safeParse(parseJson(raw));
        if (!parsed.success) return this.reject(connection, 'bad_message');

        this.handle(connection, parsed.data);
    }

    override onClose(connection: Connection<ConnState>): void {
        this.buckets.delete(connection);
        const stillConnected = [...this.getConnections()].some(
            (c) => c !== connection && c.id === connection.id,
        );
        if (stillConnected) return;

        for (const card of this.room.releaseAllBy(connection.id)) {
            this.broadcastCard(card, connection.id);
        }
        const participant = connection.state?.participant;
        if (participant) {
            this.broadcastJson({ v: 1, type: 'room:presence', event: 'left', participant });
        }
        this.schedulePersist();
    }

    private handle(connection: Connection<ConnState>, m: ClientMessage): void {
        const by = connection.id;
        const participant = connection.state?.participant ?? null;

        if (m.type === 'room:hello') {
            const next: Participant = { id: by, name: m.name, color: m.color };
            connection.setState({ participant: next });
            this.broadcastJson({
                v: 1,
                type: 'room:presence',
                event: participant ? 'updated' : 'joined',
                participant: next,
            });
            return;
        }

        // Every other action requires having introduced yourself.
        if (!participant) return this.reject(connection, 'bad_message', m.type);

        switch (m.type) {
            case 'player:cursor':
                this.broadcastJson({ v: 1, type: 'player:cursor', id: by, x: m.x, y: m.y }, [by]);
                return;
            case 'card:grab':
                return this.applyCard(connection, this.room.grab(m.cardId, by), m.cardId);
            case 'card:move':
                // Ephemeral during the drag: broadcast to others, persisted only on release.
                return this.applyCard(
                    connection,
                    this.room.move(m.cardId, by, m.x, m.y),
                    m.cardId,
                    [by],
                );
            case 'card:release':
                this.applyCard(
                    connection,
                    this.room.release(m.cardId, by, m.x, m.y, m.rotation),
                    m.cardId,
                );
                this.schedulePersist();
                return;
        }
    }

    private applyCard(
        connection: Connection,
        result: ReturnType<RoomState['grab']>,
        ref: string,
        without?: string[],
    ): void {
        if (!result.ok) {
            this.reject(connection, result.code, ref);
            // Re-sync the sender so its optimistic view snaps back to the truth.
            const truth = this.room.snapshot().find((c) => c.id === ref);
            if (truth)
                this.send(connection, {
                    v: 1,
                    type: 'card:updated',
                    seq: this.room.seq,
                    by: connection.id,
                    card: truth,
                });
            return;
        }
        this.broadcastCard(result.card, connection.id, without);
    }

    private broadcastCard(card: CardState, by: string, without?: string[]): void {
        this.broadcastJson({ v: 1, type: 'card:updated', seq: this.room.seq, by, card }, without);
    }

    private participants(): Participant[] {
        const byId = new Map<string, Participant>();
        for (const c of this.getConnections<ConnState>()) {
            const p = c.state?.participant;
            if (p) byId.set(p.id, p);
        }
        return [...byId.values()];
    }

    private uniqueIds(): Set<string> {
        return new Set([...this.getConnections()].map((c) => c.id));
    }

    private reject(connection: Connection, code: ErrorCode, ref?: string): void {
        this.send(
            connection,
            ref ? { v: 1, type: 'error', code, ref } : { v: 1, type: 'error', code },
        );
    }

    private send(connection: Connection, message: ServerMessage): void {
        connection.send(JSON.stringify(message));
    }

    private broadcastJson(message: ServerMessage, without?: string[]): void {
        this.broadcast(JSON.stringify(message), without);
    }

    private schedulePersist(): void {
        if (this.persistTimer) return;
        this.persistTimer = setTimeout(() => {
            this.persistTimer = null;
            void this.ctx.storage.put(STORAGE_KEYS.cards, this.room.snapshot());
        }, PERSIST_DEBOUNCE_MS);
    }
}
