import { Container, Graphics, Text } from 'pixi.js';
import { shortestAngleDelta, smoothingFactor } from './smoothing';
import type { CardVisual } from './types';

import { CARD_SIZE } from '@mural/shared';

export { CARD_SIZE };
const RADIUS = 10;

/**
 * A card on the mural. Position is centre-based so rotation pivots naturally.
 * Remote updates set a target that the view eases towards every frame.
 */
export class CardView extends Container {
    readonly cardId: string;
    lockedBy: string | null = null;
    private target = { x: 0, y: 0, rotation: 0 };
    private readonly lockRing = new Graphics();
    private readonly shadow = new Graphics();
    private lifted = false;

    constructor(visual: CardVisual) {
        super();
        this.cardId = visual.id;
        this.pivot.set(CARD_SIZE.width / 2, CARD_SIZE.height / 2);
        this.eventMode = 'static';
        this.cursor = 'grab';

        this.shadow
            .roundRect(4, 6, CARD_SIZE.width, CARD_SIZE.height, RADIUS)
            .fill({ color: 0x3b2a17, alpha: 0.22 });

        const body = new Graphics()
            .roundRect(0, 0, CARD_SIZE.width, CARD_SIZE.height, RADIUS)
            .fill({ color: visual.color })
            .stroke({ width: 1, color: 0x000000, alpha: 0.08 });

        // Header band, like a printed card.
        const band = new Graphics()
            .roundRect(12, 12, CARD_SIZE.width - 24, 56, 6)
            .fill({ color: 0xffffff, alpha: 0.55 });

        const title = new Text({
            text: visual.title,
            style: {
                fontFamily: 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif',
                fontSize: 22,
                fontWeight: '700',
                fill: 0x3a2d1f,
                wordWrap: true,
                wordWrapWidth: CARD_SIZE.width - 40,
            },
        });
        title.position.set(22, 26);

        this.addChild(this.shadow, this.lockRing, body, band, title);

        if (visual.label) {
            const label = new Text({
                text: visual.label,
                style: {
                    fontFamily: 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif',
                    fontSize: 14,
                    fontWeight: '600',
                    fill: 0x3a2d1f,
                },
            });
            label.alpha = 0.55;
            label.position.set(22, CARD_SIZE.height - 34);
            this.addChild(label);
        }
    }

    /** Sets the authoritative pose. `instant` skips easing (initial state, local drag). */
    setTarget(x: number, y: number, rotation: number, instant = false): void {
        this.target = { x, y, rotation };
        if (instant) {
            this.position.set(x, y);
            this.rotation = rotation;
        }
    }

    setLock(lockedBy: string | null, color: number | null): void {
        this.lockedBy = lockedBy;
        this.lockRing.clear();
        if (lockedBy && color !== null) {
            this.lockRing
                .roundRect(-5, -5, CARD_SIZE.width + 10, CARD_SIZE.height + 10, RADIUS + 4)
                .stroke({ width: 4, color });
        }
        this.setLifted(lockedBy !== null);
    }

    setLifted(lifted: boolean): void {
        if (this.lifted === lifted) return;
        this.lifted = lifted;
        this.scale.set(lifted ? 1.04 : 1);
        this.shadow.position.set(lifted ? 6 : 0, lifted ? 10 : 0);
        this.shadow.alpha = lifted ? 0.8 : 1;
    }

    update(dt: number): void {
        const k = smoothingFactor(dt);
        this.x += (this.target.x - this.x) * k;
        this.y += (this.target.y - this.y) * k;
        this.rotation += shortestAngleDelta(this.rotation, this.target.rotation) * k;
    }
}
