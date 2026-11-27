import { Graphics } from 'pixi.js';
import type { Tool } from '@mural/shared';
import { crayonTexture } from './crayon-texture';
import { distanceToPolyline, type Point } from './geometry';

export const TOOL_STYLE: Record<Tool, { width: number; alpha: number }> = {
    marker: { width: 8, alpha: 0.95 },
    crayon: { width: 16, alpha: 0.85 },
};

function colorNumber(hex: string): number {
    return Number.parseInt(hex.replace('#', ''), 16);
}

/** One freehand stroke. Redrawn in full when points are appended (≤ 1000 points). */
export class StrokeView extends Graphics {
    readonly strokeId: string;
    readonly tool: Tool;
    readonly color: string;
    private points: number[];

    constructor(id: string, tool: Tool, color: string, points: number[]) {
        super();
        this.strokeId = id;
        this.tool = tool;
        this.color = color;
        this.points = [...points];
        this.redraw();
    }

    get pointList(): readonly number[] {
        return this.points;
    }

    append(points: readonly number[]): void {
        if (points.length === 0) return;
        this.points.push(...points);
        this.redraw();
    }

    setPoints(points: readonly number[]): void {
        this.points = [...points];
        this.redraw();
    }

    hitTest(p: Point, radius: number): boolean {
        return distanceToPolyline(p, this.points) <= TOOL_STYLE[this.tool].width / 2 + radius;
    }

    private redraw(): void {
        this.clear();
        const [x0, y0] = this.points;
        if (x0 === undefined || y0 === undefined) return;
        const { width, alpha } = TOOL_STYLE[this.tool];
        const color = colorNumber(this.color);
        const style = {
            width,
            color,
            alpha,
            cap: 'round' as const,
            join: 'round' as const,
            ...(this.tool === 'crayon' ? { texture: crayonTexture() } : {}),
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
