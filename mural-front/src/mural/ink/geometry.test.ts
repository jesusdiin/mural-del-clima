import { describe, expect, it } from 'vitest';
import { CARD_SIZE } from '@mural/shared';
import {
    arrowBetween,
    distanceToPolyline,
    distanceToSegment,
    exitPoint,
    sampleQuadratic,
} from './geometry';

describe('distanceToSegment', () => {
    it('measures to the closest point, clamped to the segment ends', () => {
        const a = { x: 0, y: 0 };
        const b = { x: 10, y: 0 };
        expect(distanceToSegment({ x: 5, y: 3 }, a, b)).toBe(3);
        expect(distanceToSegment({ x: 13, y: 4 }, a, b)).toBe(5);
    });

    it('works on polylines and single points', () => {
        expect(distanceToPolyline({ x: 10, y: 5 }, [0, 0, 10, 0, 10, 10])).toBe(0);
        expect(distanceToPolyline({ x: 3, y: 4 }, [0, 0])).toBe(5);
    });
});

describe('exitPoint', () => {
    const card = { x: 0, y: 0, rotation: 0 };

    it('leaves through the right edge when aiming right', () => {
        const p = exitPoint(card, { x: 1000, y: 0 });
        expect(p.x).toBeCloseTo(CARD_SIZE.width / 2);
        expect(p.y).toBeCloseTo(0);
    });

    it('leaves through the bottom edge when aiming down, plus margin', () => {
        const p = exitPoint(card, { x: 0, y: 1000 }, 10);
        expect(p.y).toBeCloseTo(CARD_SIZE.height / 2 + 10);
    });

    it('respects rotation', () => {
        // Rotated 90°, the long side is horizontal: aiming right exits at half the height.
        const p = exitPoint({ ...card, rotation: Math.PI / 2 }, { x: 1000, y: 0 });
        expect(p.x).toBeCloseTo(CARD_SIZE.height / 2);
    });
});

describe('arrowBetween', () => {
    it('runs from the edge of A to the edge of B, pointing at B', () => {
        const g = arrowBetween({ x: 0, y: 0, rotation: 0 }, { x: 1000, y: 0, rotation: 0 }, 0, 0);
        if (!g) throw new Error('expected an arrow');
        expect(g.start.x).toBeCloseTo(CARD_SIZE.width / 2);
        expect(g.end.x).toBeCloseTo(1000 - CARD_SIZE.width / 2);
        expect(g.tangent.x).toBeCloseTo(1);
        expect(sampleQuadratic(g, 4)).toHaveLength(10);
    });

    it('returns null when the cards overlap', () => {
        expect(arrowBetween({ x: 0, y: 0, rotation: 0 }, { x: 50, y: 0, rotation: 0 })).toBeNull();
    });
});
