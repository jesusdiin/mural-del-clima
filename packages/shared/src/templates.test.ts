import { describe, expect, it } from 'vitest';
import { batchCount, cardsOfBatch, DEMO_TEMPLATE } from './templates';

describe('DEMO_TEMPLATE', () => {
    it('has 5 batches of 5 cards with unique ids', () => {
        expect(batchCount(DEMO_TEMPLATE)).toBe(5);
        for (let b = 0; b < 5; b++) expect(cardsOfBatch(DEMO_TEMPLATE, b)).toHaveLength(5);
        expect(new Set(DEMO_TEMPLATE.cards.map((c) => c.id)).size).toBe(25);
    });
});
