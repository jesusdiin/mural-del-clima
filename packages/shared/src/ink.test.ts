import { describe, expect, it } from 'vitest';
import { cardContainsPoint, CARD_SIZE } from './domain';
import { clientMessageSchema } from './protocol';

describe('cardContainsPoint', () => {
    const card = { x: 500, y: 500, rotation: 0 };

    it('matches the card rectangle around its centre', () => {
        expect(cardContainsPoint(card, 500, 500)).toBe(true);
        expect(cardContainsPoint(card, 500 + CARD_SIZE.width / 2 - 1, 500)).toBe(true);
        expect(cardContainsPoint(card, 500 + CARD_SIZE.width / 2 + 1, 500)).toBe(false);
    });

    it('accounts for rotation', () => {
        const rotated = { ...card, rotation: Math.PI / 2 };
        // The sides swap: the short side now runs horizontally.
        expect(cardContainsPoint(rotated, 500, 500 + CARD_SIZE.width / 2 - 2)).toBe(true);
        expect(cardContainsPoint(rotated, 500 + CARD_SIZE.height / 2 + 2, 500)).toBe(false);
    });

    it('accounts for scale', () => {
        const big = { ...card, scale: 2 };
        expect(cardContainsPoint(big, 500 + CARD_SIZE.width - 2, 500)).toBe(true);
        expect(cardContainsPoint(big, 500 + CARD_SIZE.width + 2, 500)).toBe(false);
    });
});

describe('drawing messages', () => {
    it('accepts integer point pairs within the per-message limit', () => {
        const ok = { v: 1, type: 'drawing:update', strokeId: 's1', points: [1, 2, 3, 4] };
        expect(clientMessageSchema.safeParse(ok).success).toBe(true);
    });

    it('rejects odd, fractional, empty or oversized point lists', () => {
        const base = { v: 1, type: 'drawing:update', strokeId: 's1' };
        expect(clientMessageSchema.safeParse({ ...base, points: [1, 2, 3] }).success).toBe(false);
        expect(clientMessageSchema.safeParse({ ...base, points: [1.5, 2] }).success).toBe(false);
        expect(clientMessageSchema.safeParse({ ...base, points: [] }).success).toBe(false);
        const big = Array.from({ length: 122 }, (_, i) => i);
        expect(clientMessageSchema.safeParse({ ...base, points: big }).success).toBe(false);
    });

    it('only accepts known tools and hex colours', () => {
        const start = { v: 1, type: 'drawing:start', strokeId: 's1', x: 0, y: 0 };
        expect(
            clientMessageSchema.safeParse({ ...start, tool: 'marker', color: '#112233' }).success,
        ).toBe(true);
        expect(
            clientMessageSchema.safeParse({ ...start, tool: 'laser', color: '#112233' }).success,
        ).toBe(false);
        expect(
            clientMessageSchema.safeParse({ ...start, tool: 'marker', color: 'red' }).success,
        ).toBe(false);
    });
});
