import {
    Application,
    Container,
    Graphics,
    Rectangle,
    Texture,
    TilingSprite,
    type FederatedPointerEvent,
} from 'pixi.js';
import { Viewport } from 'pixi-viewport';
import {
    DEFAULT_CANVAS,
    type Canvas,
    type Connection,
    type Sticker,
    type Stroke,
    type Tool,
} from '@mural/shared';
import { CardView } from './CardView';
import { CursorLayer } from './CursorLayer';
import { Emitter } from '@/utils/emitter';
import { randomId } from '@/utils/id';
import { InkLayer } from './ink/InkLayer';
import { isShapeTool, shapePoints, type ShapeTool } from './ink/shapes';
import { isNoteKind, type StickerView } from './ink/StickerView';
import { createPaperTexture, DESK_COLORS } from './kraft-texture';
import type {
    CardPlacement,
    CardVisual,
    EngineTool,
    MuralEngineEvents,
    ParticipantVisual,
    Selection,
} from './types';

interface DragState {
    card: CardView;
    offsetX: number;
    offsetY: number;
    downX: number;
    downY: number;
}

interface StickerDrag {
    view: StickerView;
    offsetX: number;
    offsetY: number;
    downX: number;
    downY: number;
    moved: boolean;
}

interface ShapeDraft {
    id: string;
    shape: ShapeTool;
    x0: number;
    y0: number;
    points: number[];
}

const MAX_ZOOM = 3;
/** Minimum distance (world units) between recorded stroke points. */
const MIN_POINT_DISTANCE = 2;
/** Eraser radius in screen pixels, so it feels the same at every zoom. */
const ERASER_RADIUS_PX = 14;
/** A press that moves less than this (screen px) is a click: it selects. */
const CLICK_SLOP_PX = 5;
const DEAL_DISTANCE = 700;
const DEAL_STAGGER = 160;
/** Optimistic z for a sticker until the server assigns the real one. */
const PENDING_Z = 1_500_000_000;
/** Washi-tape colours from the HxNF palette, for the corners of the paper. */
const TAPE_COLORS = [0xe0fa49, 0xfd8cbb, 0x0be340, 0xff8636];
const HISTORY_LIMIT = 100;

function hexToNumber(hex: string): number {
    return Number.parseInt(hex.replace('#', ''), 16);
}

/**
 * Pixi scene for the mural. Framework-agnostic: knows nothing about Vue, Pinia or the
 * network. Callers push state in (setCards/applyPlacement) and listen to intent events out.
 *
 * Layers, bottom to top: desk → kraft paper → table objects (strokes, stickers, arrows,
 * stacked in placement order) → cards (always above everything placed on the table) → cursors.
 */
export class MuralEngine extends Emitter<MuralEngineEvents> {
    private readonly cards = new Map<string, CardView>();
    private visuals = new Map<string, CardVisual>();
    private readonly participants = new Map<string, ParticipantVisual>();
    /** Everything that belongs to the mural itself (exported as the PNG). */
    private readonly world = new Container();
    private readonly surface = new TilingSprite({ texture: Texture.WHITE, width: 1, height: 1 });
    private readonly shadow = new Graphics();
    private readonly tape = new Container();
    private canvas: Canvas = { ...DEFAULT_CANVAS };
    private limiting = false;
    private readonly cardLayer = new Container({ sortableChildren: true });
    private readonly inkLayer = new InkLayer();
    private readonly cursorLayer = new CursorLayer();
    private drag: DragState | null = null;
    private stickerDrag: StickerDrag | null = null;
    private shape: ShapeDraft | null = null;
    private tool: EngineTool = 'hand';
    private inkColor = '#1d3557';
    private strokeSize = 1;
    /** Freehand tool used to draw shapes. */
    private shapeStyle: Tool = 'marker';
    private stickerKind: string | null = null;
    private noteColor = '#e0fa49';
    private lastStickerDown: { id: string; at: number } | null = null;
    /** A sticker handled this press: the table must not act on it too. */
    private pressConsumed = false;
    private stickerScale = 1;
    private pen: { id: string; lastX: number; lastY: number } | null = null;
    private erasing = false;
    private selfId: string | null = null;
    private selection: Selection | null = null;
    /** Our own strokes and stickers, newest last, for undo. */
    private readonly history: Array<{ kind: 'stroke' | 'sticker'; id: string }> = [];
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
            background: DESK_COLORS.light,
            antialias: true,
            autoDensity: true,
            // 1.5× is crisp on retina screens at a fraction of the fill cost of 2×.
            resolution: Math.min(window.devicePixelRatio || 1, 1.5),
            preference: 'webgl',
        });
        host.appendChild(app.canvas);

        const viewport = new Viewport({
            screenWidth: app.screen.width,
            screenHeight: app.screen.height,
            worldWidth: DEFAULT_CANVAS.width,
            worldHeight: DEFAULT_CANVAS.height,
            events: app.renderer.events,
            passiveWheel: false,
        });
        viewport
            .drag()
            .pinch()
            .wheel({ smooth: 4 })
            .decelerate({ friction: 0.92 })
            .clampZoom({ minScale: 0.04, maxScale: MAX_ZOOM });
        app.stage.addChild(viewport);

        const engine = new MuralEngine(app, viewport);
        engine.buildScene();
        return engine;
    }

    private buildScene(): void {
        this.world.addChild(this.surface, this.tape, this.inkLayer, this.cardLayer);
        this.viewport.addChild(this.shadow, this.world, this.cursorLayer);
        this.inkLayer.onStickerDown = (view, e) => this.startStickerDrag(view, e);
        this.layoutCanvas();
        this.fitView();

        this.app.renderer.on('resize', (w: number, h: number) => {
            this.viewport.resize(w, h);
            this.keepInView();
        });
        this.viewport.on('zoomed', () => {
            this.keepInView();
            this.cursorLayer.setZoom(this.viewport.scale.x);
        });
        this.viewport.on('moved', () => this.keepInView());
        this.viewport.on('pointerdown', (e) => this.onPointerDown(e));
        this.viewport.on('pointermove', (e) => this.onPointerMove(e));
        this.viewport.on('pointerup', (e) => this.onPointerUp(e));
        this.viewport.on('pointerupoutside', (e) => this.onPointerUp(e));

        this.app.ticker.add((ticker) => {
            const dt = ticker.deltaMS / 1000;
            for (const card of this.cards.values()) {
                if (card !== this.drag?.card) card.update(dt);
                else card.tickFlip(dt);
            }
            this.inkLayer.flush();
            this.inkLayer.updateConnections((id) => {
                const card = this.cards.get(id);
                return card
                    ? { x: card.x, y: card.y, rotation: card.rotation, size: card.cardScale }
                    : null;
            });
            this.cursorLayer.update(dt);
        });
    }

    // ---------- Canvas: size, paper, theme ----------

    /** Shared canvas size and paper type. */
    setCanvas(canvas: Canvas): void {
        const sizeChanged =
            canvas.width !== this.canvas.width || canvas.height !== this.canvas.height;
        this.canvas = { ...canvas };
        this.layoutCanvas();
        if (sizeChanged) this.fitView();
    }

    get canvasInfo(): Canvas {
        return { ...this.canvas };
    }

    /** Light or dark table around the paper. */
    setTheme(theme: 'light' | 'dark'): void {
        this.app.renderer.background.color = DESK_COLORS[theme];
    }

    private layoutCanvas(): void {
        const { width, height, paper } = this.canvas;
        this.surface.texture = createPaperTexture(paper);
        this.surface.width = width;
        this.surface.height = height;
        this.shadow.clear().rect(14, 20, width, height).fill({ color: 0x000000, alpha: 0.28 });
        this.tape.removeChildren().forEach((c) => c.destroy());
        const corners = [
            [0, 0, -0.6],
            [width, 0, 0.6],
            [0, height, 0.6],
            [width, height, -0.6],
        ] as const;
        corners.forEach(([x, y, r], i) => {
            const piece = new Graphics()
                .rect(-130, -32, 260, 64)
                .fill({ color: TAPE_COLORS[i % TAPE_COLORS.length] ?? 0xe0fa49, alpha: 0.85 });
            piece.position.set(x, y);
            piece.rotation = r;
            this.tape.addChild(piece);
        });
    }

    // ---------- View: zoom, orientation, export ----------

    /** Scale at which the whole canvas fits on screen in the current orientation. */
    private fitScale(): number {
        const { width, height } = this.canvas;
        const quarter = Math.round(this.viewport.rotation / (Math.PI / 2));
        const sideways = Math.abs(quarter) % 2 === 1;
        const w = sideways ? height : width;
        const h = sideways ? width : height;
        return Math.min(this.app.screen.width / (w * 1.06), this.app.screen.height / (h * 1.06));
    }

    /** Fits the whole canvas on screen (keeps the current orientation). */
    fitView(): void {
        const scale = this.fitScale();
        this.viewport.scale.set(scale);
        this.centerOn(this.canvas.width / 2, this.canvas.height / 2);
        this.cursorLayer.setZoom(scale);
    }

    /** Zooms around the centre of the screen. */
    zoomBy(factor: number): void {
        const centre = { x: this.app.screen.width / 2, y: this.app.screen.height / 2 };
        const world = this.viewport.toWorld(centre.x, centre.y);
        this.viewport.scale.set(this.viewport.scale.x * factor);
        this.centerOn(world.x, world.y);
        this.keepInView();
        this.cursorLayer.setZoom(this.viewport.scale.x);
    }

    /**
     * Keeps the table on screen: no zooming out beyond "whole canvas" and the centre of the
     * screen always over the paper, so nobody gets lost in the empty desk.
     */
    private keepInView(): void {
        if (this.limiting) return;
        this.limiting = true;
        try {
            const min = this.fitScale() * 0.9;
            const s = this.viewport.scale.x;
            const cx = this.app.screen.width / 2;
            const cy = this.app.screen.height / 2;
            const centre = this.viewport.toWorld(cx, cy);
            let changed = false;
            if (s < min || s > MAX_ZOOM) {
                this.viewport.scale.set(clamp(s, min, MAX_ZOOM));
                changed = true;
            }
            const x = clamp(centre.x, 0, this.canvas.width);
            const y = clamp(centre.y, 0, this.canvas.height);
            if (changed || x !== centre.x || y !== centre.y) this.centerOn(x, y);
        } finally {
            this.limiting = false;
        }
    }

    /**
     * Turns the table for this viewer only (like walking around it), keeping the point at
     * the centre of the screen in place.
     */
    rotateView(delta: number): void {
        const cx = this.app.screen.width / 2;
        const cy = this.app.screen.height / 2;
        const world = this.viewport.toWorld(cx, cy);
        this.viewport.rotation += delta;
        this.centerOn(world.x, world.y);
        this.keepInView();
    }

    get viewRotation(): number {
        return this.viewport.rotation;
    }

    private centerOn(wx: number, wy: number): void {
        const cx = this.app.screen.width / 2;
        const cy = this.app.screen.height / 2;
        const p = this.viewport.toGlobal({ x: wx, y: wy });
        this.viewport.x += cx - p.x;
        this.viewport.y += cy - p.y;
    }

    /** Renders the mural (paper, objects, cards; no cursors) to a PNG blob. */
    async exportPng(maxSide = 4000): Promise<Blob> {
        const { width, height } = this.canvas;
        const resolution = Math.min(1, maxSide / Math.max(width, height));
        const selected = this.selection;
        this.markSelected(null); // no selection frames in the export
        try {
            const canvas = this.app.renderer.extract.canvas({
                target: this.world,
                frame: new Rectangle(0, 0, width, height),
                resolution,
                clearColor: '#ffffff',
            }) as HTMLCanvasElement;
            return await new Promise<Blob>((resolve, reject) =>
                canvas.toBlob(
                    (b) => (b ? resolve(b) : reject(new Error('export failed'))),
                    'image/png',
                ),
            );
        } finally {
            this.markSelected(selected);
        }
    }

    // ---------- Tools and ink ----------

    /** Switches what the pointer does. Drawing tools disable panning by drag. */
    setTool(tool: EngineTool, color: string, size = 1, shapeStyle: Tool = 'marker'): void {
        this.inkColor = color;
        this.strokeSize = size;
        this.shapeStyle = shapeStyle;
        if (tool === this.tool) return;
        this.finishPen();
        this.erasing = false;
        this.cancelDrag();
        this.tool = tool;
        const pans = tool === 'hand';
        if (pans) {
            this.viewport.plugins.resume('drag');
            this.viewport.plugins.resume('decelerate');
        } else {
            this.viewport.plugins.pause('drag');
            this.viewport.plugins.pause('decelerate');
        }
        this.viewport.cursor =
            tool === 'hand' ? 'default' : tool === 'eraser' ? 'cell' : 'crosshair';
        for (const card of this.cards.values()) card.cursor = pans ? 'grab' : 'inherit';
    }

    /** Which sticker the sticker tool stamps, and how big. */
    setSticker(kind: string | null, scale: number): void {
        this.stickerKind = kind;
        this.stickerScale = scale;
    }

    /** Resolves a sticker kind to its image URL. */
    setStickerCatalog(srcOf: (kind: string) => string | null): void {
        this.inkLayer.setStickerCatalog(srcOf);
    }

    setInk(strokes: Stroke[], connections: Connection[], stickers: Sticker[] = []): void {
        this.pen = null;
        this.shape = null;
        this.stickerDrag = null;
        this.inkLayer.setAll(strokes, connections, stickers);
        if (this.selection?.kind === 'sticker' && !this.inkLayer.sticker(this.selection.id)) {
            this.select(null);
        } else {
            this.markSelected(this.selection);
        }
    }

    startRemoteStroke(id: string, tool: Tool, color: string, x: number, y: number, size = 1): void {
        this.inkLayer.startLive(id, tool, color, x, y, size);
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

    /** Authoritative sticker state; the one being dragged keeps following the pointer. */
    applySticker(sticker: Sticker): void {
        if (this.stickerDrag?.view.stickerId === sticker.id) {
            this.stickerDrag.view.zIndex = sticker.z;
            return;
        }
        const view = this.inkLayer.upsertSticker(sticker);
        if (this.selection?.kind === 'sticker' && this.selection.id === sticker.id) {
            view.setSelected(true);
        }
    }

    removeSticker(id: string): void {
        if (this.stickerDrag?.view.stickerId === id) this.stickerDrag = null;
        this.inkLayer.removeSticker(id);
        if (this.selection?.kind === 'sticker' && this.selection.id === id) this.select(null);
    }

    /** Removes our most recent stroke/arrow/sticker that still exists. */
    undo(): boolean {
        while (this.history.length > 0) {
            const item = this.history.pop();
            if (!item) break;
            if (item.kind === 'sticker' && this.inkLayer.sticker(item.id)) {
                this.inkLayer.removeSticker(item.id);
                this.emit('erase', { strokes: [], connections: [], stickers: [item.id] });
                return true;
            }
            if (item.kind === 'stroke' && this.inkLayer.hasStroke(item.id)) {
                this.inkLayer.removeStroke(item.id);
                this.emit('erase', { strokes: [item.id], connections: [], stickers: [] });
                return true;
            }
            // A stroke drawn card-to-card became an arrow with the same id.
            if (item.kind === 'stroke' && this.inkLayer.hasConnection(item.id)) {
                this.inkLayer.removeConnection(item.id);
                this.emit('erase', { strokes: [], connections: [item.id], stickers: [] });
                return true;
            }
        }
        return false;
    }

    private remember(kind: 'stroke' | 'sticker', id: string): void {
        this.history.push({ kind, id });
        if (this.history.length > HISTORY_LIMIT) this.history.shift();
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
        if (this.selection?.kind === 'card' && !this.cards.has(this.selection.id)) {
            this.select(null);
        } else {
            this.markSelected(this.selection);
        }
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

    // ---------- Selection (local only) ----------

    select(selection: Selection | null): void {
        const same =
            selection?.kind === this.selection?.kind && selection?.id === this.selection?.id;
        if (same) return;
        const exists =
            selection === null ||
            (selection.kind === 'card'
                ? this.cards.has(selection.id)
                : !!this.inkLayer.sticker(selection.id));
        this.selection = exists ? selection : null;
        this.markSelected(this.selection);
        this.emit('select', { selection: this.selection });
    }

    private markSelected(selection: Selection | null): void {
        for (const card of this.cards.values()) {
            card.setSelected(selection?.kind === 'card' && card.cardId === selection.id);
        }
        for (const view of this.inkLayer.stickerViews()) {
            view.setSelected(selection?.kind === 'sticker' && view.stickerId === selection.id);
        }
    }

    /** Current face, size and angle of a card, for the UI. */
    cardInfo(id: string): { flipped: boolean; scale: number; rotation: number } | null {
        const card = this.cards.get(id);
        return card
            ? { flipped: card.isFlipped, scale: card.cardScale, rotation: card.targetRotation }
            : null;
    }

    stickerPosition(id: string): { x: number; y: number } | null {
        const view = this.inkLayer.sticker(id);
        return view ? { x: view.x, y: view.y } : null;
    }

    /** Current size and angle of a sticker, for the UI. */
    stickerInfo(id: string): { scale: number; rotation: number } | null {
        const view = this.inkLayer.sticker(id);
        return view ? { scale: view.currentScale, rotation: view.rotationValue } : null;
    }

    private addCard(placement: CardPlacement): CardView | null {
        const visual = this.visuals.get(placement.id);
        if (!visual || this.cards.has(placement.id)) return null;
        const card = new CardView(visual);
        card.cursor = this.tool === 'hand' ? 'grab' : 'inherit';
        card.on('pointerdown', (e) => this.startDrag(card, e));
        this.cards.set(card.cardId, card);
        this.cardLayer.addChild(card);
        card.setFlipped(placement.flipped, true);
        this.applyPlacement(placement, true);
        return card;
    }

    /** Applies an authoritative placement coming from the server. */
    applyPlacement(p: CardPlacement, instant = false): void {
        const card = this.cards.get(p.id);
        if (!card) return;
        card.zIndex = this.drag?.card === card ? card.zIndex : p.z;
        card.setLock(p.lockedBy, this.lockColor(p.lockedBy));
        card.setFlipped(p.flipped, instant);

        if (this.drag?.card === card) {
            // Someone else holds it: the server refused our grab, so give it back.
            if (p.lockedBy && p.lockedBy !== this.selfId) {
                this.cancelDrag();
            } else {
                // Local drag is ahead of the echo: keep following the pointer, take size/angle.
                card.setTarget(card.x, card.y, p.rotation, false, p.scale);
                card.position.set(card.x, card.y);
                return;
            }
        }
        card.setTarget(p.x, p.y, p.rotation, instant, p.scale);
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
        // Card and sticker textures belong to the Assets cache (reused on the next visit).
        this.app.destroy(true, { children: true });
    }

    private lockColor(lockedBy: string | null): number | null {
        if (!lockedBy) return null;
        const p = this.participants.get(lockedBy);
        return p ? hexToNumber(p.color) : 0x888888;
    }

    private isDrawTool(tool: EngineTool): tool is Tool {
        return (
            tool === 'pen' ||
            tool === 'marker' ||
            tool === 'crayon' ||
            tool === 'brush' ||
            tool === 'highlighter'
        );
    }

    private onPointerDown(e: FederatedPointerEvent): void {
        if (e.button !== 0) return;
        if (this.pressConsumed) {
            this.pressConsumed = false;
            return;
        }
        if (this.stickerDrag || this.drag) return; // a sticker/card took this press
        const world = this.viewport.toWorld(e.global);
        const x = Math.round(world.x);
        const y = Math.round(world.y);
        if (this.tool === 'eraser') {
            this.erasing = true;
            this.eraseAt(world.x, world.y);
        } else if (this.isDrawTool(this.tool)) {
            const id = randomId('s_');
            this.pen = { id, lastX: x, lastY: y };
            this.inkLayer.startLive(id, this.tool, this.inkColor, x, y, this.strokeSize);
            this.emit('strokeStart', {
                id,
                tool: this.tool,
                color: this.inkColor,
                size: this.strokeSize,
                x,
                y,
            });
        } else if (isShapeTool(this.tool)) {
            const id = randomId('s_');
            this.shape = { id, shape: this.tool, x0: x, y0: y, points: [x, y] };
            this.inkLayer.startLive(id, this.shapeStyle, this.inkColor, x, y, this.strokeSize);
        } else if (this.tool === 'note' || this.tool === 'text') {
            this.placeNote(this.tool, world.x, world.y);
        } else if (this.tool === 'sticker' && this.stickerKind) {
            this.placeSticker(world.x, world.y);
        } else if (this.tool === 'hand') {
            // Pressing the bare table clears the selection.
            this.select(null);
        }
    }

    private placeSticker(x: number, y: number): void {
        if (!this.stickerKind) return;
        const id = randomId('k_');
        const sticker: Sticker = {
            id,
            by: this.selfId ?? 'me',
            kind: this.stickerKind,
            x: clamp(x, 0, this.canvas.width),
            y: clamp(y, 0, this.canvas.height),
            scale: this.stickerScale,
            rotation: Math.round((Math.random() - 0.5) * 0.3 * 100) / 100,
            z: PENDING_Z,
        };
        this.inkLayer.upsertSticker(sticker);
        this.remember('sticker', id);
        this.emit('stickerPlace', {
            id,
            kind: sticker.kind,
            x: sticker.x,
            y: sticker.y,
            scale: sticker.scale,
            rotation: sticker.rotation,
        });
        this.select({ kind: 'sticker', id });
    }

    /** Drops an empty post-it / text box and opens its editor. */
    private placeNote(kind: 'note' | 'text', x: number, y: number): void {
        const id = randomId('k_');
        const color = kind === 'note' ? this.noteColor : this.inkColor;
        const sticker: Sticker = {
            id,
            by: this.selfId ?? 'me',
            kind,
            x: clamp(x, 0, this.canvas.width),
            y: clamp(y, 0, this.canvas.height),
            scale: 1,
            rotation: kind === 'note' ? Math.round((Math.random() - 0.5) * 0.12 * 100) / 100 : 0,
            z: PENDING_Z,
            text: '',
            color,
        };
        this.inkLayer.upsertSticker(sticker);
        this.remember('sticker', id);
        this.emit('stickerPlace', {
            id,
            kind,
            x: sticker.x,
            y: sticker.y,
            scale: 1,
            rotation: sticker.rotation,
            note: { text: '', color },
        });
        this.select({ kind: 'sticker', id });
        this.editNote(id);
    }

    /** Asks the UI to open the text editor over a post-it / text box. */
    editNote(id: string): void {
        const view = this.inkLayer.sticker(id);
        if (!view || !isNoteKind(view.kind)) return;
        const p = this.viewport.toGlobal({ x: view.x, y: view.y });
        const zoom = this.viewport.scale.x;
        this.emit('noteEdit', {
            id,
            kind: view.kind,
            text: view.text,
            color: view.color,
            x: p.x,
            y: p.y,
            width: view.box.w * zoom,
            zoom: zoom * view.currentScale,
        });
    }

    /** Local preview of a post-it's text while typing. */
    previewNote(id: string, text: string): void {
        this.inkLayer.sticker(id)?.setText(text);
    }

    isNote(id: string): boolean {
        const view = this.inkLayer.sticker(id);
        return !!view && isNoteKind(view.kind);
    }

    /** Post-it colour for the note tool. */
    setNoteColor(color: string): void {
        this.noteColor = color;
    }

    private onPointerUp(e: FederatedPointerEvent): void {
        this.endDrag(e);
        this.endStickerDrag(e);
        this.finishPen();
        this.finishShape();
        this.erasing = false;
    }

    private finishPen(): void {
        if (!this.pen) return;
        const { id } = this.pen;
        this.pen = null;
        this.remember('stroke', id);
        this.emit('strokeEnd', { id });
    }

    /** Sends a finished shape as a regular stroke (start, all points, end). */
    private finishShape(): void {
        const draft = this.shape;
        if (!draft) return;
        this.shape = null;
        const [x0 = 0, y0 = 0, ...rest] = draft.points;
        if (rest.length < 2) {
            this.inkLayer.removeStroke(draft.id); // a click, not a shape
            return;
        }
        this.remember('stroke', draft.id);
        this.emit('strokeStart', {
            id: draft.id,
            tool: this.shapeStyle,
            color: this.inkColor,
            size: this.strokeSize,
            x: x0,
            y: y0,
        });
        this.emit('strokePoints', { id: draft.id, points: rest });
        this.emit('strokeEnd', { id: draft.id });
    }

    private eraseAt(x: number, y: number): void {
        const hits = this.inkLayer.hitTest({ x, y }, ERASER_RADIUS_PX / this.viewport.scale.x);
        if (hits.strokes.length + hits.connections.length + hits.stickers.length === 0) return;
        // Optimistic: the server confirms with drawing:removed / connection:removed / sticker:removed.
        hits.strokes.forEach((id) => this.inkLayer.removeStroke(id));
        hits.connections.forEach((id) => this.inkLayer.removeConnection(id));
        hits.stickers.forEach((id) => this.removeSticker(id));
        this.emit('erase', hits);
    }

    private startDrag(card: CardView, e: FederatedPointerEvent): void {
        if (this.tool !== 'hand' || e.button !== 0) return; // drawing tools draw over cards
        if (card.lockedBy && card.lockedBy !== this.selfId) {
            this.select({ kind: 'card', id: card.cardId }); // can still be read, not moved
            return;
        }
        const world = this.viewport.toWorld(e.global);
        this.drag = {
            card,
            offsetX: world.x - card.x,
            offsetY: world.y - card.y,
            downX: e.global.x,
            downY: e.global.y,
        };
        this.viewport.plugins.pause('drag');
        this.viewport.plugins.pause('decelerate');
        card.cursor = 'grabbing';
        card.zIndex = Number.MAX_SAFE_INTEGER;
        card.setLifted(true);
        this.emit('cardGrab', { id: card.cardId });
    }

    /** Stickers can be dragged with the hand AND with the sticker tool (no tool switch). */
    private startStickerDrag(view: StickerView, e: FederatedPointerEvent): void {
        if (e.button !== 0) return;
        const now = performance.now();
        const again =
            this.lastStickerDown?.id === view.stickerId && now - this.lastStickerDown.at < 400;
        this.lastStickerDown = { id: view.stickerId, at: now };
        const notes = view.isNote && (this.tool === 'note' || this.tool === 'text');
        if (this.tool !== 'hand' && this.tool !== 'sticker' && !notes) return;
        if (again && view.isNote) {
            this.select({ kind: 'sticker', id: view.stickerId });
            this.editNote(view.stickerId);
            this.stickerDrag = null;
            this.pressConsumed = true;
            return;
        }
        this.pressConsumed = true;
        const world = this.viewport.toWorld(e.global);
        this.stickerDrag = {
            view,
            offsetX: world.x - view.x,
            offsetY: world.y - view.y,
            downX: e.global.x,
            downY: e.global.y,
            moved: false,
        };
        view.zIndex = PENDING_Z;
        view.cursor = 'grabbing';
        this.viewport.plugins.pause('drag');
        this.viewport.plugins.pause('decelerate');
        this.select({ kind: 'sticker', id: view.stickerId });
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
        if (this.shape) {
            const draft = this.shape;
            draft.points = shapePoints(draft.shape, draft.x0, draft.y0, world.x, world.y);
            this.inkLayer.replaceLive(draft.id, draft.points);
            return;
        }
        if (this.erasing) {
            this.eraseAt(world.x, world.y);
            return;
        }
        if (this.stickerDrag) {
            const d = this.stickerDrag;
            if (
                !d.moved &&
                Math.hypot(e.global.x - d.downX, e.global.y - d.downY) < CLICK_SLOP_PX
            ) {
                return;
            }
            d.moved = true;
            const x = clamp(world.x - d.offsetX, 0, this.canvas.width);
            const y = clamp(world.y - d.offsetY, 0, this.canvas.height);
            d.view.position.set(x, y);
            this.emit('stickerMove', { id: d.view.stickerId, x, y, final: false });
            return;
        }
        if (!this.drag) return;
        const { card, offsetX, offsetY } = this.drag;
        const x = clamp(world.x - offsetX, 0, this.canvas.width);
        const y = clamp(world.y - offsetY, 0, this.canvas.height);
        card.setTarget(x, y, card.targetRotation, true);
        card.rotation = card.targetRotation;
        this.emit('cardDrag', { id: card.cardId, x, y });
    }

    private endDrag(e?: FederatedPointerEvent): void {
        if (!this.drag) return;
        const { card, downX, downY } = this.drag;
        const clicked =
            e !== undefined && Math.hypot(e.global.x - downX, e.global.y - downY) < CLICK_SLOP_PX;
        this.releaseDragState();
        this.emit('cardDrop', {
            id: card.cardId,
            x: card.x,
            y: card.y,
            rotation: card.targetRotation,
        });
        if (clicked) this.select({ kind: 'card', id: card.cardId });
    }

    private endStickerDrag(_e?: FederatedPointerEvent): void {
        if (!this.stickerDrag) return;
        const { view, moved } = this.stickerDrag;
        this.stickerDrag = null;
        view.cursor = 'grab';
        if (this.tool === 'hand') {
            this.viewport.plugins.resume('drag');
            this.viewport.plugins.resume('decelerate');
        }
        // A click only selects; a drag sends the final position (and raises it to the top).
        if (moved) {
            this.emit('stickerMove', { id: view.stickerId, x: view.x, y: view.y, final: true });
        }
    }

    private cancelDrag(): void {
        if (this.drag) this.releaseDragState();
        if (this.stickerDrag) this.endStickerDrag();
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
