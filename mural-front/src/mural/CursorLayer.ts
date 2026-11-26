import { Container, Graphics, Text } from 'pixi.js';
import { smoothingFactor } from './smoothing';

interface CursorEntry {
    view: Container;
    target: { x: number; y: number };
    lastSeen: number;
}

const IDLE_FADE_MS = 4000;

/** Remote participants' pointers. Kept at constant screen size regardless of zoom. */
export class CursorLayer extends Container {
    private readonly cursors = new Map<string, CursorEntry>();
    private zoom = 1;

    constructor() {
        super();
        this.eventMode = 'none';
    }

    upsert(id: string, x: number, y: number, name: string, color: number): void {
        let entry = this.cursors.get(id);
        if (!entry) {
            const view = new Container();
            const arrow = new Graphics()
                .moveTo(0, 0)
                .lineTo(0, 18)
                .lineTo(5, 14)
                .lineTo(9, 22)
                .lineTo(12, 21)
                .lineTo(8, 13)
                .lineTo(14, 13)
                .closePath()
                .fill({ color })
                .stroke({ width: 1.5, color: 0xffffff });
            const label = new Text({
                text: name,
                style: {
                    fontFamily: 'ui-rounded, system-ui, sans-serif',
                    fontSize: 12,
                    fontWeight: '600',
                    fill: 0xffffff,
                },
            });
            const pill = new Graphics()
                .roundRect(0, 0, label.width + 12, label.height + 6, 8)
                .fill({ color });
            pill.position.set(14, 20);
            label.position.set(20, 23);
            view.addChild(arrow, pill, label);
            view.position.set(x, y);
            view.scale.set(1 / this.zoom);
            this.addChild(view);
            entry = { view, target: { x, y }, lastSeen: performance.now() };
            this.cursors.set(id, entry);
        }
        entry.target = { x, y };
        entry.lastSeen = performance.now();
    }

    ids(): string[] {
        return [...this.cursors.keys()];
    }

    remove(id: string): void {
        const entry = this.cursors.get(id);
        if (!entry) return;
        entry.view.destroy({ children: true });
        this.cursors.delete(id);
    }

    setZoom(zoom: number): void {
        this.zoom = zoom;
        for (const { view } of this.cursors.values()) view.scale.set(1 / zoom);
    }

    update(dt: number): void {
        const k = smoothingFactor(dt, 14);
        const now = performance.now();
        for (const { view, target, lastSeen } of this.cursors.values()) {
            view.x += (target.x - view.x) * k;
            view.y += (target.y - view.y) * k;
            view.alpha = now - lastSeen > IDLE_FADE_MS ? 0.35 : 1;
        }
    }
}
