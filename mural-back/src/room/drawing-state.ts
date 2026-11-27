import {
    LIMITS,
    pointCount,
    type Connection,
    type ErrorCode,
    type Stroke,
    type Tool,
} from '@mural/shared';

export interface InkSnapshot {
    strokes: Stroke[];
    connections: Connection[];
}

export interface InkLimits {
    maxStrokePoints: number;
    maxRoomPoints: number;
    maxConnections: number;
}

/** Returns the id of the top-most released card under a point, or null. */
export type CardLookup = (x: number, y: number) => string | null;

type Fail = { ok: false; code: ErrorCode };
export type StartResult = { ok: true; stroke: Stroke; discarded: string[] } | Fail;
export type AppendResult = { ok: true; points: number[] } | Fail;
export type EndResult =
    | { ok: true; kind: 'stroke'; stroke: Stroke }
    | { ok: true; kind: 'connection'; connection: Connection; fromStroke: string }
    | { ok: true; kind: 'discarded'; strokeId: string }
    | Fail;

/**
 * Authoritative ink of a room: committed strokes, card-to-card connections and the
 * strokes being drawn right now. Pure and synchronous, like RoomState.
 *
 * Points are budgeted room-wide (committed + in progress) so snapshots and the initial
 * room:state stay small however long a session runs.
 */
export class DrawingState {
    private readonly strokes = new Map<string, Stroke>();
    private readonly connections = new Map<string, Connection>();
    private readonly live = new Map<string, Stroke>();
    private totalPoints = 0;

    constructor(
        snapshot: InkSnapshot = { strokes: [], connections: [] },
        private readonly limits: InkLimits = LIMITS,
    ) {
        for (const stroke of snapshot.strokes) {
            this.strokes.set(stroke.id, { ...stroke, points: [...stroke.points] });
            this.totalPoints += pointCount(stroke.points);
        }
        for (const connection of snapshot.connections) {
            this.connections.set(connection.id, { ...connection });
        }
    }

    snapshot(): InkSnapshot {
        return {
            strokes: [...this.strokes.values()].map((s) => ({ ...s, points: [...s.points] })),
            connections: [...this.connections.values()].map((c) => ({ ...c })),
        };
    }

    get usedPoints(): number {
        return this.totalPoints;
    }

    start(
        by: string,
        strokeId: string,
        tool: Tool,
        color: string,
        x: number,
        y: number,
    ): StartResult {
        if (this.idTaken(strokeId)) return { ok: false, code: 'bad_message' };
        // One pen per participant: an unfinished stroke is dropped when a new one starts.
        const discarded = this.discardAllBy(by);
        if (this.totalPoints + 1 > this.limits.maxRoomPoints) {
            return { ok: false, code: 'limit_reached' };
        }
        const stroke: Stroke = { id: strokeId, by, tool, color, points: [x, y] };
        this.live.set(strokeId, stroke);
        this.totalPoints += 1;
        return { ok: true, stroke: { ...stroke, points: [x, y] }, discarded };
    }

    /** Appends points to an in-progress stroke, trimmed to the per-stroke and room limits. */
    append(by: string, strokeId: string, points: readonly number[]): AppendResult {
        const stroke = this.live.get(strokeId);
        if (!stroke) return { ok: false, code: 'not_found' };
        if (stroke.by !== by) return { ok: false, code: 'not_owner' };

        const room = this.limits.maxRoomPoints - this.totalPoints;
        const perStroke = this.limits.maxStrokePoints - pointCount(stroke.points);
        const allowed = Math.max(0, Math.min(room, perStroke, pointCount(points)));
        if (allowed === 0) return { ok: false, code: 'limit_reached' };

        const accepted = points.slice(0, allowed * 2);
        stroke.points.push(...accepted);
        this.totalPoints += allowed;
        return { ok: true, points: accepted };
    }

    /**
     * Finishes a stroke. If it starts on one card and ends on another, it becomes a
     * directed connection instead (unless that exact connection already exists).
     */
    end(by: string, strokeId: string, cardAt: CardLookup): EndResult {
        const stroke = this.live.get(strokeId);
        if (!stroke) return { ok: false, code: 'not_found' };
        if (stroke.by !== by) return { ok: false, code: 'not_owner' };
        this.live.delete(strokeId);

        const n = pointCount(stroke.points);
        if (n < 2) return this.drop(stroke);

        const [x0 = 0, y0 = 0] = stroke.points;
        const xn = stroke.points[stroke.points.length - 2] ?? 0;
        const yn = stroke.points[stroke.points.length - 1] ?? 0;
        const from = cardAt(x0, y0);
        const to = cardAt(xn, yn);

        if (from && to && from !== to) {
            this.totalPoints -= n; // connections carry no points
            const duplicate = [...this.connections.values()].some(
                (c) => c.from === from && c.to === to,
            );
            if (duplicate || this.connections.size >= this.limits.maxConnections) {
                return { ok: true, kind: 'discarded', strokeId };
            }
            const connection: Connection = { id: strokeId, by, from, to, color: stroke.color };
            this.connections.set(connection.id, connection);
            return {
                ok: true,
                kind: 'connection',
                connection: { ...connection },
                fromStroke: strokeId,
            };
        }

        this.strokes.set(stroke.id, stroke);
        return { ok: true, kind: 'stroke', stroke: { ...stroke, points: [...stroke.points] } };
    }

    removeStroke(strokeId: string): boolean {
        const stroke = this.strokes.get(strokeId);
        if (!stroke) return false;
        this.strokes.delete(strokeId);
        this.totalPoints -= pointCount(stroke.points);
        return true;
    }

    removeConnection(connectionId: string): boolean {
        return this.connections.delete(connectionId);
    }

    /** Drops every unfinished stroke of a participant (new stroke, or disconnect). */
    discardAllBy(by: string): string[] {
        const ids: string[] = [];
        for (const stroke of [...this.live.values()]) {
            if (stroke.by === by) {
                this.live.delete(stroke.id);
                this.totalPoints -= pointCount(stroke.points);
                ids.push(stroke.id);
            }
        }
        return ids;
    }

    private drop(stroke: Stroke): EndResult {
        this.totalPoints -= pointCount(stroke.points);
        return { ok: true, kind: 'discarded', strokeId: stroke.id };
    }

    private idTaken(id: string): boolean {
        return this.live.has(id) || this.strokes.has(id) || this.connections.has(id);
    }
}
