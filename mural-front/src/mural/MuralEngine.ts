import {
    Application,
    Container,
    Graphics,
    TilingSprite,
    type FederatedPointerEvent,
} from 'pixi.js';
import { Viewport } from 'pixi-viewport';
import { MURAL_BOUNDS, type Connection, type Stroke, type Tool } from '@mural/shared';
import { CardView } from './CardView';
import { CursorLayer } from './CursorLayer';
import { Emitter } from '@/utils/emitter';
import { randomId } from '@/utils/id';
import { InkLayer } from './ink/InkLayer';
import { createKraftTexture } from './kraft-texture';
import type {
    CardPlacement,
    CardVisual,
    EngineTool,
    MuralEngineEvents,
    ParticipantVisual,
} from './types';

interface DragState {
    card: CardView;
    offsetX: number;
    offsetY: number;
}

const DESK_COLOR = 0xe7dfcf;
/** Minimum distance (world units) between recorded stroke points. */
const MIN_POINT_DISTANCE = 2;
/** Eraser radius in screen pixels, so it feels the same at every zoom. */
const ERASER_RADIUS_PX = 14;
const DEAL_DISTANCE = 700;
const DEAL_STAGGER = 160;

function hexToNumber(hex: string): number {
    return Number.parseInt(hex.replace('#', ''), 16);
}

/**
 * Pixi scene for the mural. Framework-agnostic: knows nothing about Vue, Pinia or the
 * network. Callers push state in (setCards/applyPlacement) and listen to intent events out.
 */
export class MuralEngine extends Emitter<MuralEngineEvents> {
    private readonly cards = new Map<string, CardView>();
    private visuals = new Map<string, CardVisual>();
    private readonly participants = new Map<string, ParticipantVisual>();
    private readonly cardLayer = new Container({ sortableChildren: true });
    private readonly inkLayer = new InkLayer();
    private readonly cursorLayer = new CursorLayer();
    private drag: DragState | null = null;
    private tool: EngineTool = 'hand';
    private inkColor = '#1d3557';
    private pen: { id: string; lastX: number; lastY: number } | null = null;
    private erasing = false;
    private selfId: string | null = null;
    private destroyed = false;

    private constructor(
        private readonly app: Application,
        private readonly viewport: Viewport,
    ) {
        super();
    }

    static async create(host: HTMLElement): Promise<MuralEngine> {
        const app = new Application();
        await app.init({
            resizeTo: host,
            background: DESK_COLOR,
            antialias: true,
            autoDensity: true,
            resolution: Math.min(window.devicePixelRatio || 1, 2),
        });
        host.appendChild(app.canvas);

        const viewport = new Viewport({
            screenWidth: app.screen.width,
            screenHeight: app.screen.height,
            worldWidth: MURAL_BOUNDS.width,
            worldHeight: MURAL_BOUNDS.height,
            events: app.renderer.events,
            passiveWheel: false,
        });
        viewport
            .drag()
            .pinch()
            .wheel({ smooth: 4 })
            .decelerate({ friction: 0.92 })
            .clampZoom({ minScale: 0.15, maxScale: 2.5 });
        app.stage.addChild(viewport);

        const engine = new MuralEngine(app, viewport);
        engine.buildScene();
        return engine;
    }

    private buildScene(): void {
        const { width, height } = MURAL_BOUNDS;
        const shadow = new Graphics()
            .rect(10, 14, width, height)
            .fill({ color: 0x5b4630, alpha: 0.18 });
        const surface = new TilingSprite({ texture: createKraftTexture(), width, height });
        this.viewport.addChild(shadow, surface, this.cardLayer, this.inkLayer, this.cursorLayer);

        this.viewport.fit(true, width * 1.1, height * 1.1);
        this.viewport.moveCenter(width / 2, height / 2);
        this.cursorLayer.setZoom(this.viewport.scale.x);

        this.app.renderer.on('resize', (w: number, h: number) => this.viewport.resize(w, h));
        this.viewport.on('zoomed', () => this.cursorLayer.setZoom(this.viewport.scale.x));
        this.viewport.on('pointerdown', (e) => this.onPointerDown(e));
        this.viewport.on('pointermove', (e) => this.onPointerMove(e));
        this.viewport.on('pointerup', () => this.onPointerUp());
        this.viewport.on('pointerupoutside', () => this.onPointerUp());

        this.app.ticker.add((ticker) => {
            const dt = ticker.deltaMS / 1000;
            for (const card of this.cards.values()) {
                if (card !== this.drag?.card) card.update(dt);
            }
            this.inkLayer.updateConnections((id) => this.cards.get(id) ?? null);
            this.cursorLayer.update(dt);
        });
    }

    // ---------- Tools and ink ----------

    /** Switches what the pointer does. Drawing tools disable panning by drag. */
    setTool(tool: EngineTool, color: string): void {
        this.inkColor = color;
        if (tool === this.tool) return;
        this.finishPen();
        this.erasing = false;
        this.cancelDrag();
        this.tool = tool;
        if (tool === 'hand') {
            this.viewport.plugins.resume('drag');
            this.viewport.plugins.resume('decelerate');
        } else {
            this.viewport.plugins.pause('drag');
            this.viewport.plugins.pause('decelerate');
        }
        this.viewport.cursor =
            tool === 'hand' ? 'default' : tool === 'eraser' ? 'cell' : 'crosshair';
        for (const card of this.cards.values()) card.cursor = tool === 'hand' ? 'grab' : 'inherit';
    }

    setInk(strokes: Stroke[], connections: Connection[]): void {
        this.pen = null;
        this.inkLayer.setAll(strokes, connections);
    }

    startRemoteStroke(id: string, tool: Tool, color: string, x: number, y: number): void {
        this.inkLayer.startLive(id, tool, color, x, y);
    }

    appendRemoteStroke(id: string, points: readonly number[]): void {
        this.inkLayer.appendLive(id, points);
    }

    commitStroke(stroke: Stroke): void {
        this.inkLayer.commit(stroke);
    }

    removeStroke(id: string): void {
        if (this.pen?.id === id) this.pen = null;
        this.inkLayer.removeStroke(id);
    }

    addConnection(connection: Connection, fromStroke?: string): void {
        this.inkLayer.addConnection(connection, fromStroke);
    }

    removeConnection(id: string): void {
        this.inkLayer.removeConnection(id);
    }

    /** Diagnostics for tests. */
    inkStats(): ReturnType<InkLayer['stats']> {
        return this.inkLayer.stats();
    }

    setSelfId(id: string): void {
        this.selfId = id;
    }

    setParticipants(list: ParticipantVisual[]): void {
        this.participants.clear();
        for (const p of list) this.participants.set(p.id, p);
        for (const id of this.cursorLayer.ids()) {
            if (!this.participants.has(id)) this.cursorLayer.remove(id);
        }
        for (const card of this.cards.values()) {
            card.setLock(card.lockedBy, this.lockColor(card.lockedBy));
        }
    }

    /** Registers what every card looks like. Only placed cards are drawn. */
    setCardVisuals(visuals: CardVisual[]): void {
        this.visuals = new Map(visuals.map((v) => [v.id, v]));
    }

    /** Replaces the full card set (initial state and after reconnection). */
    setCards(placements: CardPlacement[]): void {
        this.cancelDrag();
        for (const card of this.cards.values()) card.destroy({ children: true });
        this.cards.clear();
        for (const placement of placements) this.addCard(placement);
        this.inkLayer.updateConnections((id) => this.cards.get(id) ?? null);
    }

    /**
     * Adds newly released cards with a dealing animation: each card slides in from
     * beyond the left edge to its spot, staggered, using the regular easing.
     */
    addCards(placements: CardPlacement[]): void {
        placements.forEach((placement, i) => {
            const card = this.addCard(placement);
            if (!card) return;
            card.position.set(placement.x - DEAL_DISTANCE - i * DEAL_STAGGER, placement.y);
            card.rotation = placement.rotation - 0.4;
        });
    }

    cardCount(): number {
        return this.cards.size;
    }

    private addCard(placement: CardPlacement): CardView | null {
        const visual = this.visuals.get(placement.id);
        if (!visual || this.cards.has(placement.id)) return null;
        const card = new CardView(visual);
        card.on('pointerdown', (e) => this.startDrag(card, e));
        card.on('pointerupoutside', () => this.endDrag());
        this.cards.set(card.cardId, card);
        this.cardLayer.addChild(card);
        this.applyPlacement(placement, true);
        return card;
    }

    /** Applies an authoritative placement coming from the server. */
    applyPlacement(p: CardPlacement, instant = false): void {
        const card = this.cards.get(p.id);
        if (!card) return;
        card.zIndex = p.z;
        card.setLock(p.lockedBy, this.lockColor(p.lockedBy));

        if (this.drag?.card === card) {
            // Someone else holds it: the server refused our grab, so give it back.
            if (p.lockedBy && p.lockedBy !== this.selfId) {
                this.cancelDrag();
            } else {
                return; // Local drag is ahead of the echo; keep following the pointer.
            }
        }
        card.setTarget(p.x, p.y, p.rotation, instant);
    }

    setCursor(id: string, x: number, y: number): void {
        const p = this.participants.get(id);
        if (!p || id === this.selfId) return;
        this.cursorLayer.upsert(id, x, y, p.name, hexToNumber(p.color));
    }

    removeCursor(id: string): void {
        this.cursorLayer.remove(id);
    }

    /** Diagnostics for tests: world and screen position of a card's centre. */
    inspectCard(
        id: string,
    ): { world: { x: number; y: number }; screen: { x: number; y: number } } | null {
        const card = this.cards.get(id);
        if (!card) return null;
        const screen = this.viewport.toScreen(card.x, card.y);
        return { world: { x: card.x, y: card.y }, screen: { x: screen.x, y: screen.y } };
    }

    destroy(): void {
        if (this.destroyed) return;
        this.destroyed = true;
        this.clear();
        this.app.destroy(true, { children: true, texture: true });
    }

    private lockColor(lockedBy: string | null): number | null {
        if (!lockedBy) return null;
        const p = this.participants.get(lockedBy);
        return p ? hexToNumber(p.color) : 0x888888;
    }

    private onPointerDown(e: FederatedPointerEvent): void {
        if (e.button !== 0) return;
        const world = this.viewport.toWorld(e.global);
        if (this.tool === 'eraser') {
            this.erasing = true;
            this.eraseAt(world.x, world.y);
        } else if (this.tool === 'crayon' || this.tool === 'marker') {
            const id = randomId('s_');
            const x = Math.round(world.x);
            const y = Math.round(world.y);
            this.pen = { id, lastX: x, lastY: y };
            this.inkLayer.startLive(id, this.tool, this.inkColor, x, y);
            this.emit('strokeStart', { id, tool: this.tool, color: this.inkColor, x, y });
        }
    }

    private onPointerUp(): void {
        this.endDrag();
        this.finishPen();
        this.erasing = false;
    }

    private finishPen(): void {
        if (!this.pen) return;
        const { id } = this.pen;
        this.pen = null;
        this.emit('strokeEnd', { id });
    }

    private eraseAt(x: number, y: number): void {
        const hits = this.inkLayer.hitTest({ x, y }, ERASER_RADIUS_PX / this.viewport.scale.x);
        if (hits.strokes.length === 0 && hits.connections.length === 0) return;
        // Optimistic: the server confirms with drawing:removed / connection:removed.
        hits.strokes.forEach((id) => this.inkLayer.removeStroke(id));
        hits.connections.forEach((id) => this.inkLayer.removeConnection(id));
        this.emit('erase', hits);
    }

    private startDrag(card: CardView, e: FederatedPointerEvent): void {
        if (this.tool !== 'hand') return; // drawing tools draw over cards
        if (card.lockedBy && card.lockedBy !== this.selfId) return; // let the viewport pan
        const world = this.viewport.toWorld(e.global);
        this.drag = { card, offsetX: world.x - card.x, offsetY: world.y - card.y };
        this.viewport.plugins.pause('drag');
        this.viewport.plugins.pause('decelerate');
        card.cursor = 'grabbing';
        card.zIndex = Number.MAX_SAFE_INTEGER;
        card.setLifted(true);
        this.emit('cardGrab', { id: card.cardId });
    }

    private onPointerMove(e: FederatedPointerEvent): void {
        const world = this.viewport.toWorld(e.global);
        this.emit('pointerMove', { x: world.x, y: world.y });
        if (this.pen) {
            const x = Math.round(world.x);
            const y = Math.round(world.y);
            if (Math.hypot(x - this.pen.lastX, y - this.pen.lastY) >= MIN_POINT_DISTANCE) {
                this.pen.lastX = x;
                this.pen.lastY = y;
                this.inkLayer.appendLive(this.pen.id, [x, y]);
                this.emit('strokePoints', { id: this.pen.id, points: [x, y] });
            }
            return;
        }
        if (this.erasing) {
            this.eraseAt(world.x, world.y);
            return;
        }
        if (!this.drag) return;
        const { card, offsetX, offsetY } = this.drag;
        const x = clamp(world.x - offsetX, 0, MURAL_BOUNDS.width);
        const y = clamp(world.y - offsetY, 0, MURAL_BOUNDS.height);
        card.setTarget(x, y, card.rotation, true);
        this.emit('cardDrag', { id: card.cardId, x, y });
    }

    private endDrag(): void {
        if (!this.drag) return;
        const { card } = this.drag;
        this.releaseDragState();
        this.emit('cardDrop', { id: card.cardId, x: card.x, y: card.y, rotation: card.rotation });
    }

    private cancelDrag(): void {
        if (this.drag) this.releaseDragState();
    }

    private releaseDragState(): void {
        if (!this.drag) return;
        this.drag.card.cursor = 'grab';
        this.drag = null;
        if (this.tool === 'hand') {
            this.viewport.plugins.resume('drag');
            this.viewport.plugins.resume('decelerate');
        }
    }
}

function clamp(v: number, min: number, max: number): number {
    return Math.min(Math.max(v, min), max);
}
