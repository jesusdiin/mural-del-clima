import { Server, type Connection, type WSMessage } from 'partyserver';
import {
    canvasSchema,
    DEFAULT_CANVAS,
    type Canvas,
    clientMessageSchema,
    ACTIVE_TEMPLATE,
    LIMITS,
    parseJson,
    type CardState,
    type ClientMessage,
    type ErrorCode,
    type Participant,
    type ServerMessage,
} from '@mural/shared';
import { DrawingState, type InkSnapshot } from './drawing-state';
import { generateKey, hashKey, verifyKey } from './facilitator-key';
import { RoomState, type RoomSnapshot } from './room-state';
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
const STORAGE_KEYS = {
    created: 'created',
    facilitatorKeyHash: 'facilitatorKeyHash',
    room: 'room',
} as const;

/** Everything persisted for a room under STORAGE_KEYS.room. */
type PersistedRoom = RoomSnapshot & Partial<InkSnapshot> & { canvas?: Canvas };

function isSnapshot(value: unknown): value is PersistedRoom {
    return (
        typeof value === 'object' &&
        value !== null &&
        typeof (value as RoomSnapshot).releasedBatches === 'number' &&
        Array.isArray((value as RoomSnapshot).cards)
    );
}

/**
 * One Durable Object per session room. Authoritative for batches, card placement, locks
 * and roles.
 * Hibernation is off in this phase: in-memory state lives as long as the DO; card
 * placement is persisted to DO storage and restored in onStart.
 */
export class MuralRoom extends Server<Cloudflare.Env> {
    static override options = { hibernate: false };

    private room!: RoomState;
    private ink!: DrawingState;
    private created = false;
    private facilitatorKeyHash: string | null = null;
    private persistTimer: ReturnType<typeof setTimeout> | null = null;
    private canvas: Canvas = { ...DEFAULT_CANVAS };
    private readonly buckets = new WeakMap<Connection, TokenBucket>();
    /** Per-connection message queue: keeps order even though `hello` verification is async. */
    private readonly queues = new WeakMap<Connection, Promise<void>>();

    override async onStart(): Promise<void> {
        this.created = (await this.ctx.storage.get<boolean>(STORAGE_KEYS.created)) ?? false;
        this.facilitatorKeyHash =
            (await this.ctx.storage.get<string>(STORAGE_KEYS.facilitatorKeyHash)) ?? null;
        const saved = await this.ctx.storage.get<unknown>(STORAGE_KEYS.room);
        this.room = isSnapshot(saved)
            ? RoomState.fromSnapshot(ACTIVE_TEMPLATE, saved)
            : RoomState.create(ACTIVE_TEMPLATE);
        const canvas = canvasSchema.safeParse(isSnapshot(saved) ? saved.canvas : undefined);
        this.canvas = canvas.success ? canvas.data : { ...DEFAULT_CANVAS };
        // Snapshots written before ink/stickers existed lack those fields.
        this.ink = new DrawingState(
            isSnapshot(saved)
                ? {
                      strokes: saved.strokes ?? [],
                      connections: saved.connections ?? [],
                      stickers: saved.stickers ?? [],
                  }
                : undefined,
        );
    }

    /**
     * Internal HTTP API used by the Worker entry. POST creates the room and returns the
     * facilitator key (only its hash is stored); GET checks the room exists.
     */
    override async onRequest(request: Request): Promise<Response> {
        if (request.method === 'POST') {
            if (this.created) return new Response('exists', { status: 409 });
            const facilitatorKey = generateKey();
            this.facilitatorKeyHash = await hashKey(facilitatorKey);
            this.created = true;
            await this.ctx.storage.put({
                [STORAGE_KEYS.created]: true,
                [STORAGE_KEYS.facilitatorKeyHash]: this.facilitatorKeyHash,
            });
            return Response.json({ facilitatorKey }, { status: 201 });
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
            cards: this.room.cardList(),
            participants: this.participants(),
            releasedBatches: this.room.releasedBatches,
            batchCount: this.room.batchCount,
            ...this.ink.snapshot(),
            canvas: this.canvas,
        });
    }

    override onMessage(connection: Connection<ConnState>, raw: WSMessage): void {
        if (typeof raw !== 'string') return this.reject(connection, 'bad_message');
        if (raw.length > LIMITS.maxMessageBytes) return this.reject(connection, 'too_large');
        if (!this.buckets.get(connection)?.take()) return this.reject(connection, 'rate_limited');

        const parsed = clientMessageSchema.safeParse(parseJson(raw));
        if (!parsed.success) return this.reject(connection, 'bad_message');

        const message = parsed.data;
        const previous = this.queues.get(connection) ?? Promise.resolve();
        const next = previous
            .then(() => this.handle(connection, message))
            .catch((error: unknown) => {
                console.error('[room] message handling failed', error);
            });
        this.queues.set(connection, next);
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
        this.broadcastDiscarded(this.ink.discardAllBy(connection.id));
        const participant = connection.state?.participant;
        if (participant) {
            this.broadcastJson({ v: 1, type: 'room:presence', event: 'left', participant });
        }
        this.schedulePersist();
    }

    private async handle(connection: Connection<ConnState>, m: ClientMessage): Promise<void> {
        const by = connection.id;
        const participant = connection.state?.participant ?? null;

        if (m.type === 'room:hello') {
            const isFacilitator = await verifyKey(m.facilitatorKey, this.facilitatorKeyHash);
            if (m.facilitatorKey && !isFacilitator)
                this.reject(connection, 'forbidden', 'facilitatorKey');
            const next: Participant = {
                id: by,
                name: m.name,
                color: m.color,
                role: isFacilitator ? 'facilitator' : 'participant',
            };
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
            case 'card:flip':
                this.applyCard(connection, this.room.flip(m.cardId, by), m.cardId);
                this.schedulePersist();
                return;
            case 'card:rotate':
                this.applyCard(connection, this.room.rotate(m.cardId, by, m.rotation), m.cardId);
                this.schedulePersist();
                return;
            case 'card:scale':
                this.applyCard(connection, this.room.resize(m.cardId, by, m.scale), m.cardId);
                this.schedulePersist();
                return;
            case 'canvas:set':
                this.canvas = m.canvas;
                this.broadcastJson({ v: 1, type: 'canvas:updated', canvas: m.canvas, by });
                this.schedulePersist();
                return;
            case 'sticker:add':
            case 'sticker:move':
            case 'sticker:remove':
            case 'sticker:text':
            case 'sticker:transform':
                return this.handleSticker(connection, m);
            case 'batch:release':
                return this.releaseBatch(connection, participant, m.batch);
            case 'drawing:start':
            case 'drawing:update':
            case 'drawing:end':
            case 'drawing:remove':
            case 'connection:remove':
                return this.handleInk(connection, m);
        }
    }

    /** Ink: live strokes go to the others; commits and removals go to everyone. */
    private handleInk(
        connection: Connection,
        m: Extract<
            ClientMessage,
            {
                type:
                    | 'drawing:start'
                    | 'drawing:update'
                    | 'drawing:end'
                    | 'drawing:remove'
                    | 'connection:remove';
            }
        >,
    ): void {
        const by = connection.id;
        switch (m.type) {
            case 'drawing:start': {
                const r = this.ink.start(by, m.strokeId, m.tool, m.color, m.x, m.y, m.size);
                if (!r.ok) {
                    this.reject(connection, r.code, m.strokeId);
                    return this.send(connection, {
                        v: 1,
                        type: 'drawing:discarded',
                        strokeId: m.strokeId,
                    });
                }
                this.broadcastDiscarded(r.discarded);
                const { id, tool, color, size } = r.stroke;
                this.broadcastJson(
                    {
                        v: 1,
                        type: 'drawing:started',
                        strokeId: id,
                        by,
                        tool,
                        color,
                        ...(size !== undefined ? { size } : {}),
                        x: m.x,
                        y: m.y,
                    },
                    [by],
                );
                return;
            }
            case 'drawing:update': {
                const r = this.ink.append(by, m.strokeId, m.points);
                if (!r.ok) return this.reject(connection, r.code, m.strokeId);
                this.broadcastJson(
                    { v: 1, type: 'drawing:updated', strokeId: m.strokeId, points: r.points },
                    [by],
                );
                return;
            }
            case 'drawing:end': {
                const r = this.ink.end(by, m.strokeId, (x, y) => this.room.cardAt(x, y));
                if (!r.ok) return this.reject(connection, r.code, m.strokeId);
                if (r.kind === 'stroke') {
                    this.broadcastJson({ v: 1, type: 'drawing:committed', stroke: r.stroke });
                } else if (r.kind === 'connection') {
                    this.broadcastJson({
                        v: 1,
                        type: 'connection:created',
                        connection: r.connection,
                        fromStroke: r.fromStroke,
                    });
                } else {
                    this.broadcastDiscarded([r.strokeId]);
                }
                this.schedulePersist();
                return;
            }
            case 'drawing:remove':
                if (!this.ink.removeStroke(m.strokeId)) {
                    return this.reject(connection, 'not_found', m.strokeId);
                }
                this.broadcastJson({ v: 1, type: 'drawing:removed', strokeId: m.strokeId, by });
                this.schedulePersist();
                return;
            case 'connection:remove':
                if (!this.ink.removeConnection(m.connectionId)) {
                    return this.reject(connection, 'not_found', m.connectionId);
                }
                this.broadcastJson({
                    v: 1,
                    type: 'connection:removed',
                    connectionId: m.connectionId,
                    by,
                });
                this.schedulePersist();
                return;
        }
    }

    /** Stickers: live drags go to the others; adds, drops and removals go to everyone. */
    private handleSticker(
        connection: Connection,
        m: Extract<
            ClientMessage,
            {
                type:
                    | 'sticker:add'
                    | 'sticker:move'
                    | 'sticker:remove'
                    | 'sticker:transform'
                    | 'sticker:text';
            }
        >,
    ): void {
        const by = connection.id;
        if (m.type === 'sticker:remove') {
            if (!this.ink.removeSticker(m.stickerId)) {
                return this.reject(connection, 'not_found', m.stickerId);
            }
            this.broadcastJson({ v: 1, type: 'sticker:removed', stickerId: m.stickerId, by });
            this.schedulePersist();
            return;
        }
        const r =
            m.type === 'sticker:add'
                ? this.ink.addSticker(
                      by,
                      m.stickerId,
                      m.kind,
                      m.x,
                      m.y,
                      m.scale,
                      m.rotation,
                      m.text,
                      m.color,
                  )
                : m.type === 'sticker:text'
                  ? this.ink.setStickerText(m.stickerId, m.text)
                  : m.type === 'sticker:transform'
                    ? this.ink.transformSticker(m.stickerId, m.scale, m.rotation)
                    : this.ink.moveSticker(m.stickerId, m.x, m.y, m.final);
        if (!r.ok) {
            this.reject(connection, r.code, m.stickerId);
            if (m.type === 'sticker:add') {
                // Undo the sender's optimistic sticker.
                this.send(connection, {
                    v: 1,
                    type: 'sticker:removed',
                    stickerId: m.stickerId,
                    by,
                });
            }
            return;
        }
        const live = m.type === 'sticker:move' && !m.final;
        this.broadcastJson(
            { v: 1, type: 'sticker:updated', sticker: r.sticker },
            live ? [by] : undefined,
        );
        if (!live) this.schedulePersist();
    }

    private broadcastDiscarded(strokeIds: string[]): void {
        for (const strokeId of strokeIds) {
            this.broadcastJson({ v: 1, type: 'drawing:discarded', strokeId });
        }
    }

    private releaseBatch(connection: Connection, participant: Participant, batch: number): void {
        if (participant.role !== 'facilitator') {
            return this.reject(connection, 'forbidden', 'batch:release');
        }
        const result = this.room.releaseBatch(batch);
        if (!result.ok) return this.reject(connection, result.code, `batch:${batch}`);
        this.broadcastJson({
            v: 1,
            type: 'batch:released',
            seq: this.room.seq,
            batch: result.batch,
            cards: result.cards,
        });
        this.schedulePersist();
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
            const truth = this.room.cardList().find((c) => c.id === ref);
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
            const persisted: PersistedRoom = {
                ...this.room.snapshot(),
                ...this.ink.snapshot(),
                canvas: this.canvas,
            };
            void this.ctx.storage.put(STORAGE_KEYS.room, persisted);
        }, PERSIST_DEBOUNCE_MS);
    }
}
