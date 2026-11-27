import { Assets, Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import type { Sticker } from '@mural/shared';
import type { Point } from './geometry';

/** Base size (longest side, mural units) of a sticker at scale 1. */
export const STICKER_BASE_SIZE = 260;
const NOTE_SIZE = 280;
const TEXT_WIDTH = 640;

export function isNoteKind(kind: string): kind is 'note' | 'text' {
    return kind === 'note' || kind === 'text';
}

/** Readable ink on a coloured post-it. */
function contrastOn(hex: string): number {
    const n = Number.parseInt(hex.replace('#', ''), 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? 0x000000 : 0xffffff;
}

/**
 * A sticker on the table: an image sticker, a post-it (`note`) or a text box (`text`).
 * Layered with strokes by z; cards always stay above.
 */
export class StickerView extends Container {
    readonly stickerId: string;
    readonly kind: string;
    private readonly sprite = new Sprite();
    private readonly halo = new Graphics();
    private readonly ring = new Graphics();
    private noteText: Text | null = null;
    rotationValue = 0;
    text = '';
    color = '#e0fa49';
    private stickerScale = 1;
    private size = { w: STICKER_BASE_SIZE, h: STICKER_BASE_SIZE };
    private selected = false;

    constructor(sticker: Sticker, src: string | null) {
        super();
        this.stickerId = sticker.id;
        this.kind = sticker.kind;
        this.eventMode = 'static';
        this.cursor = 'grab';
        this.sprite.anchor.set(0.5);
        this.addChild(this.halo, this.ring, this.sprite);
        this.apply(sticker);
        if (isNoteKind(sticker.kind)) this.drawNote();
        else if (src) void this.load(src);
        else this.drawFallback();
    }

    get isNote(): boolean {
        return isNoteKind(this.kind);
    }

    private async load(src: string): Promise<void> {
        try {
            const texture = await Assets.load<Texture>(src);
            if (this.destroyed) return;
            this.sprite.texture = texture;
            const k = STICKER_BASE_SIZE / Math.max(texture.width, texture.height);
            this.size = { w: texture.width * k, h: texture.height * k };
            this.sprite.width = this.size.w;
            this.sprite.height = this.size.h;
            if (this.selected) this.setSelected(true);
        } catch {
            this.drawFallback();
        }
    }

    private drawFallback(): void {
        this.halo
            .clear()
            .circle(0, 0, STICKER_BASE_SIZE / 3)
            .fill({ color: 0xe0fa49 });
    }

    /** Post-it: coloured square with a flat offset shadow. Text box: words only. */
    private drawNote(): void {
        const isPostit = this.kind === 'note';
        if (!this.noteText) {
            this.noteText = new Text({
                text: '',
                style: {
                    fontFamily: 'Parkinsans, system-ui, sans-serif',
                    fontWeight: isPostit ? '500' : '600',
                    fontSize: isPostit ? 30 : 48,
                    lineHeight: isPostit ? 38 : 58,
                    wordWrap: true,
                    breakWords: true,
                    wordWrapWidth: isPostit ? NOTE_SIZE - 40 : TEXT_WIDTH,
                },
                resolution: 2,
            });
            this.noteText.anchor.set(isPostit ? 0 : 0.5);
            this.addChild(this.noteText);
        }
        const empty = this.text.trim() === '';
        this.noteText.text = empty ? (isPostit ? 'Escribe aquí…' : 'Texto') : this.text;
        this.noteText.alpha = empty ? 0.45 : 1;
        if (isPostit) {
            this.noteText.style.fill = contrastOn(this.color);
            const h = Math.max(NOTE_SIZE, this.noteText.height + 48);
            this.size = { w: NOTE_SIZE, h };
            this.halo
                .clear()
                .rect(-NOTE_SIZE / 2 + 8, -h / 2 + 10, NOTE_SIZE, h)
                .fill({ color: 0x000000, alpha: 0.22 })
                .rect(-NOTE_SIZE / 2, -h / 2, NOTE_SIZE, h)
                .fill({ color: Number.parseInt(this.color.slice(1), 16) });
            this.noteText.position.set(-NOTE_SIZE / 2 + 20, -h / 2 + 22);
        } else {
            this.noteText.style.fill = Number.parseInt(this.color.slice(1), 16);
            this.size = {
                w: Math.max(this.noteText.width, 160) + 24,
                h: Math.max(this.noteText.height, 60) + 16,
            };
            // Transparent hit area so the text box can be grabbed between letters.
            this.halo
                .clear()
                .rect(-this.size.w / 2, -this.size.h / 2, this.size.w, this.size.h)
                .fill({ color: 0xffffff, alpha: 0.001 });
            this.noteText.position.set(0, 0);
        }
        if (this.selected) this.setSelected(true);
    }

    apply(sticker: Pick<Sticker, 'x' | 'y' | 'scale' | 'rotation' | 'z' | 'text' | 'color'>): void {
        this.position.set(sticker.x, sticker.y);
        this.rotation = sticker.rotation;
        this.rotationValue = sticker.rotation;
        this.stickerScale = sticker.scale;
        this.scale.set(sticker.scale);
        this.zIndex = sticker.z;
        const textChanged = sticker.text !== undefined && sticker.text !== this.text;
        const colorChanged = sticker.color !== undefined && sticker.color !== this.color;
        if (sticker.text !== undefined) this.text = sticker.text;
        if (sticker.color !== undefined) this.color = sticker.color;
        if (this.isNote && (textChanged || colorChanged)) this.drawNote();
    }

    /** Local text preview while editing. */
    setText(text: string): void {
        this.text = text;
        if (this.isNote) this.drawNote();
    }

    get currentScale(): number {
        return this.stickerScale;
    }

    /** Size in mural units, including the sticker's scale. */
    get box(): { w: number; h: number } {
        return { w: this.size.w * this.stickerScale, h: this.size.h * this.stickerScale };
    }

    /** Selection frame (local only). */
    setSelected(selected: boolean): void {
        this.selected = selected;
        this.ring.clear();
        if (!selected) return;
        const w = this.size.w + 24;
        const h = this.size.h + 24;
        this.ring
            .roundRect(-w / 2, -h / 2, w, h, 14)
            .stroke({ width: 5 / Math.max(this.stickerScale, 0.5), color: 0x2e7dfc });
    }

    hitTest(p: Point, radius: number): boolean {
        const r = (Math.max(this.size.w, this.size.h) / 2) * this.stickerScale * 0.8;
        return Math.hypot(p.x - this.x, p.y - this.y) <= r + radius;
    }
}
