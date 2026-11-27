import { CARD_SIZE } from '@mural/shared';

export interface Point {
    x: number;
    y: number;
}

export interface Pose extends Point {
    rotation: number;
    /** Card scale on the mural (1 = printed size). */
    size?: number;
}

/** Shortest distance from p to the segment a–b. */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSq = dx * dx + dy * dy;
    const t =
        lengthSq === 0
            ? 0
            : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Shortest distance from p to a polyline given as flat [x0, y0, x1, y1, …]. */
export function distanceToPolyline(p: Point, points: readonly number[]): number {
    if (points.length < 2) return Infinity;
    if (points.length === 2) return Math.hypot(p.x - (points[0] ?? 0), p.y - (points[1] ?? 0));
    let best = Infinity;
    for (let i = 0; i + 3 < points.length; i += 2) {
        const a = { x: points[i] ?? 0, y: points[i + 1] ?? 0 };
        const b = { x: points[i + 2] ?? 0, y: points[i + 3] ?? 0 };
        best = Math.min(best, distanceToSegment(p, a, b));
    }
    return best;
}

/**
 * Point where the ray from the card's centre towards `toward` leaves the card,
 * pushed out by `margin`. Handles the card's rotation.
 */
export function exitPoint(card: Pose, toward: Point, margin = 0): Point {
    const cos = Math.cos(-card.rotation);
    const sin = Math.sin(-card.rotation);
    const wx = toward.x - card.x;
    const wy = toward.y - card.y;
    // Direction in the card's local (unrotated) frame.
    const lx = wx * cos - wy * sin;
    const ly = wx * sin + wy * cos;
    const len = Math.hypot(lx, ly);
    if (len === 0) return { x: card.x, y: card.y };
    const ux = lx / len;
    const uy = ly / len;
    const hw = (CARD_SIZE.width * (card.size ?? 1)) / 2;
    const hh = (CARD_SIZE.height * (card.size ?? 1)) / 2;
    const t =
        Math.min(ux === 0 ? Infinity : hw / Math.abs(ux), uy === 0 ? Infinity : hh / Math.abs(uy)) +
        margin;
    // Back to world space.
    const rcos = Math.cos(card.rotation);
    const rsin = Math.sin(card.rotation);
    const ox = ux * t;
    const oy = uy * t;
    return { x: card.x + ox * rcos - oy * rsin, y: card.y + ox * rsin + oy * rcos };
}

export interface ArrowGeometry {
    start: Point;
    control: Point;
    end: Point;
    /** Unit direction of the curve at its end, for the arrowhead. */
    tangent: Point;
}

/** A gently curved arrow from card A's edge to card B's edge. */
export function arrowBetween(from: Pose, to: Pose, bend = 0.12, margin = 10): ArrowGeometry | null {
    const start = exitPoint(from, to, margin);
    const end = exitPoint(to, from, margin);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    // Cards overlapping: there is no room for an arrow.
    if (
        length < 8 ||
        Math.hypot(to.x - from.x, to.y - from.y) < Math.hypot(start.x - from.x, start.y - from.y)
    ) {
        return null;
    }
    const control = { x: (start.x + end.x) / 2 - dy * bend, y: (start.y + end.y) / 2 + dx * bend };
    const tx = end.x - control.x;
    const ty = end.y - control.y;
    const tl = Math.hypot(tx, ty) || 1;
    return { start, control, end, tangent: { x: tx / tl, y: ty / tl } };
}

/** Samples a quadratic curve as a flat point list (for hit testing). */
export function sampleQuadratic(g: ArrowGeometry, segments = 16): number[] {
    const out: number[] = [];
    for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const a = (1 - t) * (1 - t);
        const b = 2 * (1 - t) * t;
        const c = t * t;
        out.push(
            a * g.start.x + b * g.control.x + c * g.end.x,
            a * g.start.y + b * g.control.y + c * g.end.y,
        );
    }
    return out;
}
