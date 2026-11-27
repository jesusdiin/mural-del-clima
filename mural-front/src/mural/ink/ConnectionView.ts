import { Graphics } from 'pixi.js';
import {
    arrowBetween,
    distanceToPolyline,
    sampleQuadratic,
    type Point,
    type Pose,
} from './geometry';

const WIDTH = 8;
const HEAD = 34;

/** A directed arrow between two cards, drawn like a marker line. */
export class ConnectionView extends Graphics {
    readonly connectionId: string;
    readonly from: string;
    readonly to: string;
    private readonly color: number;
    private lastKey = '';
    private samples: number[] = [];

    constructor(id: string, from: string, to: string, color: string) {
        super();
        this.connectionId = id;
        this.from = from;
        this.to = to;
        this.color = Number.parseInt(color.replace('#', ''), 16);
    }

    /** Redraws only if either card moved since the last call. */
    update(a: Pose | null, b: Pose | null): void {
        if (!a || !b) {
            this.visible = false;
            return;
        }
        const key = `${a.x.toFixed(1)},${a.y.toFixed(1)},${a.rotation.toFixed(3)},${(a.size ?? 1).toFixed(2)}|${b.x.toFixed(1)},${b.y.toFixed(1)},${b.rotation.toFixed(3)},${(b.size ?? 1).toFixed(2)}`;
        if (key === this.lastKey) return;
        this.lastKey = key;

        const g = arrowBetween(a, b);
        this.clear();
        this.visible = g !== null;
        if (!g) {
            this.samples = [];
            return;
        }
        this.samples = sampleQuadratic(g);
        const style = {
            width: WIDTH,
            color: this.color,
            alpha: 0.95,
            cap: 'round' as const,
            join: 'round' as const,
        };

        this.moveTo(g.start.x, g.start.y)
            .quadraticCurveTo(g.control.x, g.control.y, g.end.x, g.end.y)
            .stroke(style);

        // Open arrowhead, two strokes, like it was drawn by hand.
        const { x: tx, y: ty } = g.tangent;
        const spread = 0.45;
        for (const sign of [1, -1]) {
            const angle = Math.atan2(ty, tx) + Math.PI + sign * spread;
            this.moveTo(g.end.x, g.end.y)
                .lineTo(g.end.x + Math.cos(angle) * HEAD, g.end.y + Math.sin(angle) * HEAD)
                .stroke(style);
        }
    }

    /** End points of the arrow, for diagnostics. */
    endpoints(): { start: Point; end: Point } | null {
        const n = this.samples.length;
        if (n < 4) return null;
        return {
            start: { x: this.samples[0] ?? 0, y: this.samples[1] ?? 0 },
            end: { x: this.samples[n - 2] ?? 0, y: this.samples[n - 1] ?? 0 },
        };
    }

    hitTest(p: Point, radius: number): boolean {
        return this.visible && distanceToPolyline(p, this.samples) <= WIDTH / 2 + radius;
    }
}
