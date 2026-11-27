import { Assets, Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { CARD_SIZE } from '@mural/shared';
import { shortestAngleDelta, smoothingFactor } from './smoothing';
import type { CardVisual } from './types';

export { CARD_SIZE };
const RADIUS = 12;
const FLIP_SPEED = 7; // half-turns per second

/**
 * A card on the mural, drawn from its printed artwork. Position is centre-based so rotation
 * pivots naturally. Remote updates set a target that the view eases towards every frame.
 * Turning it over animates a horizontal squash, swapping the face at the midpoint.
 */
export class CardView extends Container {
    readonly cardId: string;
    lockedBy: string | null = null;
    private target = { x: 0, y: 0, rotation: 0, scale: 1 };
    private readonly lockRing = new Graphics();
    private readonly selectRing = new Graphics();
    private readonly shadow = new Graphics();
    private readonly face = new Container();
    private readonly art = new Sprite();
    private readonly placeholder = new Container();
    private readonly textures: { front: Texture | null; back: Texture | null } = {
        front: null,
        back: null,
    };
    private lifted = false;
    private flipped = false;
    private flipPhase: 'idle' | 'closing' | 'opening' = 'idle';
    private squash = 1;
    private baseScale = 1;

    constructor(visual: CardVisual) {
        super();
        this.cardId = visual.id;
        this.eventMode = 'static';
        this.cursor = 'grab';
        const { width: w, height: h } = CARD_SIZE;

        this.shadow
            .roundRect(-w / 2 + 4, -h / 2 + 7, w, h, RADIUS)
            .fill({ color: 0x1a1a1a, alpha: 0.28 });

        // Placeholder while the artwork loads.
        const placeholder = new Graphics()
            .roundRect(-w / 2, -h / 2, w, h, RADIUS)
            .fill({ color: 0xffffff })
            .stroke({ width: 2, color: 0x000000, alpha: 0.12 });
        const title = new Text({
            text: [visual.number, visual.title].filter(Boolean).join('  '),
            style: {
                fontFamily: 'Parkinsans, system-ui, sans-serif',
                fontSize: 22,
                fontWeight: '600',
                fill: 0x111111,
                wordWrap: true,
                wordWrapWidth: w - 40,
                align: 'center',
            },
        });
        title.anchor.set(0.5);

        this.art.anchor.set(0.5);
        this.art.visible = false;
        // No mask: the printed artwork is already a clean rectangle, and per-card stencil
        // masks were both expensive and, on some GPUs, kept the art from rendering at all.
        const border = new Graphics()
            .rect(-w / 2, -h / 2, w, h)
            .stroke({ width: 1.5, color: 0x000000, alpha: 0.22 });

        this.placeholder.addChild(placeholder, title);
        this.face.addChild(this.placeholder, this.art, border);
        this.addChild(this.shadow, this.lockRing, this.selectRing, this.face);

        void this.load('front', visual.front);
        void this.load('back', visual.back);
    }

    private async load(side: 'front' | 'back', src: string): Promise<void> {
        try {
            const texture = await Assets.load<Texture>(src);
            if (this.destroyed) return;
            this.textures[side] = texture;
            this.showFace();
        } catch {
            // Keep the placeholder; the title still identifies the card.
        }
    }

    private showFace(): void {
        const texture = this.flipped ? this.textures.back : this.textures.front;
        if (!texture) {
            this.art.visible = false;
            return;
        }
        this.art.texture = texture;
        this.art.width = CARD_SIZE.width;
        this.art.height = CARD_SIZE.height;
        this.art.visible = true;
        this.placeholder.visible = false;
    }

    /** Sets the authoritative pose. `instant` skips easing (initial state, local drag). */
    setTarget(x: number, y: number, rotation: number, instant = false, scale?: number): void {
        this.target = { x, y, rotation, scale: scale ?? this.target.scale };
        if (instant) {
            this.position.set(x, y);
            this.rotation = rotation;
            if (scale !== undefined) {
                this.baseScale = scale;
                this.applyScale();
            }
        }
    }

    /** Rotation the card is easing towards (authoritative or local preview). */
    get targetRotation(): number {
        return this.target.rotation;
    }

    /** Shows the picture side (false) or the text side (true), animating when it changes. */
    setFlipped(flipped: boolean, instant = false): void {
        if (flipped === this.flipped) return;
        this.flipped = flipped;
        if (instant) {
            this.flipPhase = 'idle';
            this.squash = 1;
            this.showFace();
            this.applyScale();
            return;
        }
        this.flipPhase = 'closing';
    }

    get isFlipped(): boolean {
        return this.flipped;
    }

    get cardScale(): number {
        return this.target.scale;
    }

    setLock(lockedBy: string | null, color: number | null): void {
        this.lockedBy = lockedBy;
        this.lockRing.clear();
        if (lockedBy && color !== null) {
            const { width: w, height: h } = CARD_SIZE;
            this.lockRing
                .roundRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12, RADIUS + 4)
                .stroke({ width: 5, color });
        }
        this.setLifted(lockedBy !== null);
    }

    setSelected(selected: boolean): void {
        this.selectRing.clear();
        if (!selected) return;
        const { width: w, height: h } = CARD_SIZE;
        this.selectRing
            .roundRect(-w / 2 - 10, -h / 2 - 10, w + 20, h + 20, RADIUS + 6)
            .stroke({ width: 4, color: 0x2e7dfc });
    }

    setLifted(lifted: boolean): void {
        if (this.lifted === lifted) return;
        this.lifted = lifted;
        this.shadow.position.set(lifted ? 6 : 0, lifted ? 10 : 0);
        this.shadow.alpha = lifted ? 0.8 : 1;
        this.applyScale();
    }

    private applyScale(): void {
        const s = this.baseScale * (this.lifted ? 1.04 : 1);
        this.scale.set(s * this.squash, s);
    }

    update(dt: number): void {
        const k = smoothingFactor(dt);
        this.x += (this.target.x - this.x) * k;
        this.y += (this.target.y - this.y) * k;
        this.rotation += shortestAngleDelta(this.rotation, this.target.rotation) * k;
        this.baseScale += (this.target.scale - this.baseScale) * k;
        this.tickFlip(dt);
        this.applyScale();
    }

    /** Advances the flip animation; also runs while the card is being dragged. */
    tickFlip(dt: number): void {
        if (this.flipPhase === 'closing') {
            this.squash = Math.max(0, this.squash - dt * FLIP_SPEED);
            if (this.squash === 0) {
                this.showFace();
                this.flipPhase = 'opening';
            }
        } else if (this.flipPhase === 'opening') {
            this.squash = Math.min(1, this.squash + dt * FLIP_SPEED);
            if (this.squash === 1) this.flipPhase = 'idle';
        }
    }
}
