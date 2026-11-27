import { Container, type FederatedPointerEvent } from 'pixi.js';
import type { Connection, Sticker, Stroke, Tool } from '@mural/shared';
import { ConnectionView } from './ConnectionView';
import type { Point, Pose } from './geometry';
import { StickerView } from './StickerView';
import { StrokeView } from './StrokeView';

export interface InkHits {
    strokes: string[];
    connections: string[];
    stickers: string[];
}

/** Strokes being drawn sit above every committed object until the server orders them. */
const LIVE_Z = 1_000_000_000;
/** Card-to-card arrows read above strokes and stickers (cards are still above everything). */
const ARROW_Z = 2_000_000_000;

/**
 * Everything on the table except cards: freehand strokes, stickers and card-to-card arrows.
 * Strokes and stickers stack in the order they were placed (server `z`); the card layer is
 * a sibling above this one, so cards always stay on top.
 */
export class InkLayer extends Container {
    private readonly strokes = new Map<string, StrokeView>();
    private readonly connections = new Map<string, ConnectionView>();
    private readonly stickers = new Map<string, StickerView>();
    private stickerSrc: (kind: string) => string | null = () => null;
    /** Set by the engine: a sticker was pressed (to drag it with the hand tool). */
    onStickerDown: ((view: StickerView, e: FederatedPointerEvent) => void) | null = null;

    constructor() {
        super();
        // Passive: strokes and arrows ignore the pointer; stickers opt in to be dragged.
        this.eventMode = 'passive';
        this.sortableChildren = true;
    }

    setStickerCatalog(srcOf: (kind: string) => string | null): void {
        this.stickerSrc = srcOf;
    }

    setAll(strokes: Stroke[], connections: Connection[], stickers: Sticker[] = []): void {
        const views = [
            ...this.strokes.values(),
            ...this.connections.values(),
            ...this.stickers.values(),
        ];
        for (const view of views) view.destroy({ children: true });
        this.strokes.clear();
        this.connections.clear();
        this.stickers.clear();
        for (const s of strokes) this.commit(s);
        for (const c of connections) this.addConnection(c);
        for (const s of stickers) this.upsertSticker(s);
    }

    startLive(id: string, tool: Tool, color: string, x: number, y: number, size = 1): void {
        this.removeStroke(id);
        const view = new StrokeView(id, tool, color, [x, y], size);
        view.eventMode = 'none';
        view.zIndex = LIVE_Z;
        this.strokes.set(id, view);
        this.addChild(view);
    }

    appendLive(id: string, points: readonly number[]): void {
        this.strokes.get(id)?.append(points);
    }

    /** Replaces the points of a live stroke (shape previews). */
    replaceLive(id: string, points: readonly number[]): void {
        this.strokes.get(id)?.setPoints(points);
    }

    hasStroke(id: string): boolean {
        return this.strokes.has(id);
    }

    hasConnection(id: string): boolean {
        return this.connections.has(id);
    }

    /** Redraws strokes whose points changed this frame. */
    flush(): void {
        for (const view of this.strokes.values()) view.flush();
    }

    commit(stroke: Stroke): void {
        const z = stroke.z ?? 0;
        const existing = this.strokes.get(stroke.id);
        if (existing) {
            existing.setPoints(stroke.points);
            existing.zIndex = z;
            return;
        }
        const view = new StrokeView(
            stroke.id,
            stroke.tool,
            stroke.color,
            stroke.points,
            stroke.size ?? 1,
        );
        view.eventMode = 'none';
        view.zIndex = z;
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
        view.eventMode = 'none';
        view.zIndex = ARROW_Z;
        this.connections.set(connection.id, view);
        this.addChild(view);
    }

    removeConnection(id: string): void {
        const view = this.connections.get(id);
        if (!view) return;
        view.destroy();
        this.connections.delete(id);
    }

    /** Adds a sticker or applies its new pose/layer. */
    upsertSticker(sticker: Sticker): StickerView {
        const existing = this.stickers.get(sticker.id);
        if (existing) {
            existing.apply(sticker);
            return existing;
        }
        const view = new StickerView(sticker, this.stickerSrc(sticker.kind));
        view.on('pointerdown', (e) => this.onStickerDown?.(view, e));
        this.stickers.set(sticker.id, view);
        this.addChild(view);
        return view;
    }

    stickerViews(): IterableIterator<StickerView> {
        return this.stickers.values();
    }

    sticker(id: string): StickerView | undefined {
        return this.stickers.get(id);
    }

    removeSticker(id: string): void {
        const view = this.stickers.get(id);
        if (!view) return;
        view.destroy({ children: true });
        this.stickers.delete(id);
    }

    /** Re-routes arrows whose cards moved. Cheap when nothing moved. */
    updateConnections(poseOf: (cardId: string) => Pose | null): void {
        for (const view of this.connections.values()) {
            view.update(poseOf(view.from), poseOf(view.to));
        }
    }

    hitTest(p: Point, radius: number): InkHits {
        const hits: InkHits = { strokes: [], connections: [], stickers: [] };
        for (const view of this.strokes.values()) {
            if (view.hitTest(p, radius)) hits.strokes.push(view.strokeId);
        }
        for (const view of this.connections.values()) {
            if (view.hitTest(p, radius)) hits.connections.push(view.connectionId);
        }
        for (const view of this.stickers.values()) {
            if (view.hitTest(p, radius)) hits.stickers.push(view.stickerId);
        }
        return hits;
    }

    stats(): {
        strokes: number;
        stickers: number;
        connections: Array<{ id: string; from: string; to: string; end: Point | null }>;
    } {
        return {
            strokes: this.strokes.size,
            stickers: this.stickers.size,
            connections: [...this.connections.values()].map((c) => ({
                id: c.connectionId,
                from: c.from,
                to: c.to,
                end: c.endpoints()?.end ?? null,
            })),
        };
    }
}
