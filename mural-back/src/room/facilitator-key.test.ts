import { describe, expect, it } from 'vitest';
import { generateKey, hashKey, verifyKey } from './facilitator-key';

describe('facilitator keys', () => {
    it('generates url-safe keys that fit the hello schema', () => {
        const key = generateKey();
        expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/);
        expect(generateKey()).not.toBe(key);
    });

    it('verifies only the original key', async () => {
        const key = generateKey();
        const stored = await hashKey(key);
        expect(stored).not.toContain(key);
        expect(await verifyKey(key, stored)).toBe(true);
        expect(await verifyKey(generateKey(), stored)).toBe(false);
        expect(await verifyKey(undefined, stored)).toBe(false);
        expect(await verifyKey('', stored)).toBe(false);
        expect(await verifyKey(key, null)).toBe(false);
    });
});
