/** Shape tools draw ordinary strokes whose points are generated from a drag. */
export type ShapeTool = 'line' | 'arrow' | 'rect' | 'ellipse';

export const SHAPE_TOOLS: readonly ShapeTool[] = ['line', 'arrow', 'rect', 'ellipse'];

export function isShapeTool(tool: string): tool is ShapeTool {
    return (SHAPE_TOOLS as readonly string[]).includes(tool);
}

const ELLIPSE_SEGMENTS = 72;

/** Integer polyline [x0, y0, x1, y1, …] for a shape dragged from (x0, y0) to (x1, y1). */
export function shapePoints(
    shape: ShapeTool,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
): number[] {
    const r = Math.round;
    switch (shape) {
        case 'line':
            return [r(x0), r(y0), r(x1), r(y1)];
        case 'arrow': {
            const len = Math.hypot(x1 - x0, y1 - y0);
            if (len < 1) return [r(x0), r(y0), r(x1), r(y1)];
            const head = Math.min(70, Math.max(24, len * 0.25));
            const angle = Math.atan2(y1 - y0, x1 - x0);
            const spread = 0.5;
            const lx = x1 - Math.cos(angle - spread) * head;
            const ly = y1 - Math.sin(angle - spread) * head;
            const rx = x1 - Math.cos(angle + spread) * head;
            const ry = y1 - Math.sin(angle + spread) * head;
            return [r(x0), r(y0), r(x1), r(y1), r(lx), r(ly), r(x1), r(y1), r(rx), r(ry)];
        }
        case 'rect':
            return [r(x0), r(y0), r(x1), r(y0), r(x1), r(y1), r(x0), r(y1), r(x0), r(y0)];
        case 'ellipse': {
            const cx = (x0 + x1) / 2;
            const cy = (y0 + y1) / 2;
            const rx = Math.abs(x1 - x0) / 2;
            const ry = Math.abs(y1 - y0) / 2;
            const out: number[] = [];
            for (let i = 0; i <= ELLIPSE_SEGMENTS; i++) {
                const t = (i / ELLIPSE_SEGMENTS) * Math.PI * 2;
                out.push(r(cx + Math.cos(t) * rx), r(cy + Math.sin(t) * ry));
            }
            return out;
        }
    }
}
