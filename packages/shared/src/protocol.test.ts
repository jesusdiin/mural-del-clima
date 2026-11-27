import { describe, expect, it } from 'vitest';
import { clientMessageSchema, clientMsg, parseJson, serverMessageSchema } from './protocol';

describe('clientMessageSchema', () => {
    it('accepts a valid card:move', () => {
        const m = clientMsg({ type: 'card:move', cardId: 'card-1', x: 10, y: 20 });
        expect(clientMessageSchema.safeParse(m).success).toBe(true);
    });

    it('rejects unknown types, wrong versions and non-finite numbers', () => {
        expect(clientMessageSchema.safeParse({ v: 1, type: 'session:finish' }).success).toBe(false);
        expect(
            clientMessageSchema.safeParse({ v: 2, type: 'card:grab', cardId: 'card-1' }).success,
        ).toBe(false);
        expect(
            clientMessageSchema.safeParse({
                v: 1,
                type: 'card:move',
                cardId: 'c',
                x: Infinity,
                y: 0,
            }).success,
        ).toBe(false);
    });

    it('rejects ids with unsafe characters', () => {
        expect(
            clientMessageSchema.safeParse({ v: 1, type: 'card:grab', cardId: '<script>' }).success,
        ).toBe(false);
    });

    it('does not let clients claim server-only messages', () => {
        expect(
            clientMessageSchema.safeParse({ v: 1, type: 'card:updated', seq: 1, by: 'x', card: {} })
                .success,
        ).toBe(false);
    });
});

describe('serverMessageSchema', () => {
    it('accepts an error message', () => {
        expect(serverMessageSchema.safeParse({ v: 1, type: 'error', code: 'locked' }).success).toBe(
            true,
        );
    });
});

describe('parseJson', () => {
    it('returns undefined for invalid JSON', () => {
        expect(parseJson('{nope')).toBeUndefined();
    });
});

describe('batch messages', () => {
    it('accepts batch:release with a non-negative integer', () => {
        expect(
            clientMessageSchema.safeParse(clientMsg({ type: 'batch:release', batch: 0 })).success,
        ).toBe(true);
        expect(
            clientMessageSchema.safeParse({ v: 1, type: 'batch:release', batch: -1 }).success,
        ).toBe(false);
        expect(
            clientMessageSchema.safeParse({ v: 1, type: 'batch:release', batch: 1.5 }).success,
        ).toBe(false);
    });

    it('does not let clients pick their own role in hello', () => {
        const parsed = clientMessageSchema.parse({
            v: 1,
            type: 'room:hello',
            name: 'Eve',
            color: '#000000',
            role: 'facilitator',
        });
        expect(parsed).not.toHaveProperty('role');
    });
});
