import { Graphics } from 'pixi.js';
import type { Tool } from '@mural/shared';
import { crayonTexture } from './crayon-texture';
import { distanceToPolyline, type Point } from './geometry';

/** Base width and opacity of each drawing tool, at size 1. */
export const TOOL_STYLE: Record<Tool, { width: number; alpha: number; textured?: boolean }> = {
    pen: { width: 4, alpha: 1 },
    marker: { width: 8, alpha: 0.95 },
    crayon: { width: 16, alpha: 0.85, textured: true },
    brush: { width: 22, alpha: 0.9 },
    highlighter: { width: 30, alpha: 0.35 },
};

function colorNumber(hex: string): number {
    return Number.parseInt(hex.replace('#', ''), 16);
}

/**
 * One freehand stroke (or a shape drawn as a polyline). Appending points only marks the
 * view dirty; the layer redraws dirty strokes once per frame, so fast pointer input and
 * remote bursts never redraw the same stroke several times in a frame.
 */
export class StrokeView extends Graphics {
    readonly strokeId: string;
    readonly tool: Tool;
    readonly color: string;
    readonly size: number;
    private points: number[];
    private dirty = false;

    constructor(id: string, tool: Tool, color: string, points: number[], size = 1) {
        super();
        this.strokeId = id;
        this.tool = tool;
        this.color = color;
        this.size = size;
        this.points = [...points];
        this.redraw();
    }

    get pointList(): readonly number[] {
        return this.points;
    }

    get width_(): number {
        return TOOL_STYLE[this.tool].width * this.size;
    }

    append(points: readonly number[]): void {
        if (points.length === 0) return;
        this.points.push(...points);
        this.dirty = true;
    }

    setPoints(points: readonly number[]): void {
        this.points = [...points];
        this.dirty = true;
    }

    /** Redraws if points changed since the last frame. */
    flush(): void {
        if (!this.dirty) return;
        this.dirty = false;
        this.redraw();
    }

    hitTest(p: Point, radius: number): boolean {
        return distanceToPolyline(p, this.points) <= this.width_ / 2 + radius;
    }

    private redraw(): void {
        this.clear();
        const [x0, y0] = this.points;
        if (x0 === undefined || y0 === undefined) return;
        const { alpha, textured } = TOOL_STYLE[this.tool];
        const width = this.width_;
        const color = colorNumber(this.color);
        const style = {
            width,
            color,
            alpha,
            cap: 'round' as const,
            join: 'round' as const,
            ...(textured ? { texture: crayonTexture() } : {}),
        };

        if (this.points.length === 2) {
            // A tap: draw a dot.
            this.circle(x0, y0, width / 2).fill({ color, alpha });
            return;
        }
        this.moveTo(x0, y0);
        for (let i = 2; i + 1 < this.points.length; i += 2) {
            this.lineTo(this.points[i] ?? x0, this.points[i + 1] ?? y0);
        }
        this.stroke(style);
    }
}
