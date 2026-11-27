import { Container } from 'pixi.js';
import type { Connection, Stroke, Tool } from '@mural/shared';
import { ConnectionView } from './ConnectionView';
import type { Point, Pose } from './geometry';
import { StrokeView } from './StrokeView';

export interface InkHits {
    strokes: string[];
    connections: string[];
}

/**
 * Strokes and card-to-card arrows. Live strokes (being drawn, local or remote) and
 * committed ones share the same view; the server's commit just confirms the points.
 */
export class InkLayer extends Container {
    private readonly strokes = new Map<string, StrokeView>();
    private readonly connections = new Map<string, ConnectionView>();

    constructor() {
        super();
        this.eventMode = 'none'; // never block card dragging
    }

    setAll(strokes: Stroke[], connections: Connection[]): void {
        for (const view of [...this.strokes.values(), ...this.connections.values()]) view.destroy();
        this.strokes.clear();
        this.connections.clear();
        for (const s of strokes) this.commit(s);
        for (const c of connections) this.addConnection(c);
    }

    startLive(id: string, tool: Tool, color: string, x: number, y: number): void {
        this.removeStroke(id);
        const view = new StrokeView(id, tool, color, [x, y]);
        this.strokes.set(id, view);
        this.addChild(view);
    }

    appendLive(id: string, points: readonly number[]): void {
        this.strokes.get(id)?.append(points);
    }

    commit(stroke: Stroke): void {
        const existing = this.strokes.get(stroke.id);
        if (existing) {
            existing.setPoints(stroke.points);
            return;
        }
        const view = new StrokeView(stroke.id, stroke.tool, stroke.color, stroke.points);
        this.strokes.set(stroke.id, view);
        this.addChild(view);
    }

    removeStroke(id: string): void {
        const view = this.strokes.get(id);
        if (!view) return;
        view.destroy();
        this.strokes.delete(id);
    }

    addConnection(connection: Connection, fromStroke?: string): void {
        if (fromStroke) this.removeStroke(fromStroke);
        if (this.connections.has(connection.id)) return;
        const view = new ConnectionView(
            connection.id,
            connection.from,
            connection.to,
            connection.color,
        );
        this.connections.set(connection.id, view);
        this.addChildAt(view, 0); // arrows under freehand ink
    }

    removeConnection(id: string): void {
        const view = this.connections.get(id);
        if (!view) return;
        view.destroy();
        this.connections.delete(id);
    }

    /** Re-routes arrows whose cards moved. Cheap when nothing moved. */
    updateConnections(poseOf: (cardId: string) => Pose | null): void {
        for (const view of this.connections.values()) {
            view.update(poseOf(view.from), poseOf(view.to));
        }
    }

    hitTest(p: Point, radius: number): InkHits {
        const hits: InkHits = { strokes: [], connections: [] };
        for (const view of this.strokes.values()) {
            if (view.hitTest(p, radius)) hits.strokes.push(view.strokeId);
        }
        for (const view of this.connections.values()) {
            if (view.hitTest(p, radius)) hits.connections.push(view.connectionId);
        }
        return hits;
    }

    stats(): {
        strokes: number;
        connections: Array<{ id: string; from: string; to: string; end: Point | null }>;
    } {
        return {
            strokes: this.strokes.size,
            connections: [...this.connections.values()].map((c) => ({
                id: c.connectionId,
                from: c.from,
                to: c.to,
                end: c.endpoints()?.end ?? null,
            })),
        };
    }
}
