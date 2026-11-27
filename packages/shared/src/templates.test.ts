import { describe, expect, it } from 'vitest';
import {
    batchCount,
    cardsOfBatch,
    CLIMATE_FRESK_BATCH_LABELS,
    CLIMATE_FRESK_TEMPLATE,
    DEMO_TEMPLATE,
} from './templates';

describe('DEMO_TEMPLATE', () => {
    it('has 5 batches of 5 cards with unique ids', () => {
        expect(batchCount(DEMO_TEMPLATE)).toBe(5);
        for (let b = 0; b < 5; b++) expect(cardsOfBatch(DEMO_TEMPLATE, b)).toHaveLength(5);
        expect(new Set(DEMO_TEMPLATE.cards.map((c) => c.id)).size).toBe(25);
    });
});

describe('CLIMATE_FRESK_TEMPLATE', () => {
    it('has the 42 printed cards, numbered 1..42, with unique ids', () => {
        expect(CLIMATE_FRESK_TEMPLATE.cards).toHaveLength(42);
        const numbers = CLIMATE_FRESK_TEMPLATE.cards.map((c) => c.number).sort((a, b) => a! - b!);
        expect(numbers).toEqual(Array.from({ length: 42 }, (_, i) => i + 1));
        expect(new Set(CLIMATE_FRESK_TEMPLATE.cards.map((c) => c.id)).size).toBe(42);
    });

    it('deals in 6 steps; lote 5 holds back the consequences for humanity', () => {
        expect(batchCount(CLIMATE_FRESK_TEMPLATE)).toBe(6);
        expect(CLIMATE_FRESK_BATCH_LABELS).toHaveLength(6);
        expect(cardsOfBatch(CLIMATE_FRESK_TEMPLATE, 0).map((c) => c.number)).toEqual([
            1, 5, 7, 13, 18, 21, 22,
        ]);
        expect(cardsOfBatch(CLIMATE_FRESK_TEMPLATE, 5).map((c) => c.number)).toEqual([
            37, 38, 39, 40, 42,
        ]);
    });
});
