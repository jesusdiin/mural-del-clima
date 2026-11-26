import { describe, expect, it } from 'vitest';
import { DEMO_TEMPLATE, MURAL_BOUNDS } from '@mural/shared';
import { RoomState } from './room-state';
import { TokenBucket } from './rate-limit';

const CARD = 'card-1';

describe('RoomState', () => {
    it('lays out every template card inside the mural', () => {
        const cards = RoomState.fromTemplate(DEMO_TEMPLATE).snapshot();
        expect(cards).toHaveLength(DEMO_TEMPLATE.cards.length);
        for (const c of cards) {
            expect(c.x).toBeGreaterThanOrEqual(0);
            expect(c.x).toBeLessThanOrEqual(MURAL_BOUNDS.width);
        }
    });

    it('only the lock owner can move or release a card', () => {
        const room = RoomState.fromTemplate(DEMO_TEMPLATE);
        expect(room.move(CARD, 'alice', 1, 1)).toEqual({ ok: false, code: 'not_owner' });
        expect(room.grab(CARD, 'alice').ok).toBe(true);
        expect(room.grab(CARD, 'bob')).toEqual({ ok: false, code: 'locked' });
        expect(room.move(CARD, 'bob', 1, 1)).toEqual({ ok: false, code: 'not_owner' });

        const moved = room.move(CARD, 'alice', 100, 200);
        expect(moved.ok && moved.card).toMatchObject({ x: 100, y: 200, lockedBy: 'alice' });

        const released = room.release(CARD, 'alice', 110, 210, 0.5);
        expect(released.ok && released.card).toMatchObject({ x: 110, y: 210, lockedBy: null });
        expect(room.grab(CARD, 'bob').ok).toBe(true);
    });

    it('clamps positions to the mural bounds', () => {
        const room = RoomState.fromTemplate(DEMO_TEMPLATE);
        room.grab(CARD, 'alice');
        const r = room.move(CARD, 'alice', -500, 1e9);
        expect(r.ok && r.card).toMatchObject({ x: 0, y: MURAL_BOUNDS.height });
    });

    it('brings grabbed cards to the top and bumps seq', () => {
        const room = RoomState.fromTemplate(DEMO_TEMPLATE);
        const before = room.seq;
        const r = room.grab(CARD, 'alice');
        const maxZ = Math.max(...room.snapshot().map((c) => c.z));
        expect(r.ok && r.card.z).toBe(maxZ);
        expect(room.seq).toBe(before + 1);
    });

    it('releases locks on disconnect and never restores locks from a snapshot', () => {
        const room = RoomState.fromTemplate(DEMO_TEMPLATE);
        room.grab(CARD, 'alice');
        room.grab('card-2', 'alice');
        expect(room.releaseAllBy('alice')).toHaveLength(2);

        room.grab(CARD, 'bob');
        const restored = RoomState.fromSnapshot(room.snapshot());
        expect(restored.snapshot().every((c) => c.lockedBy === null)).toBe(true);
    });

    it('rejects unknown cards', () => {
        const room = RoomState.fromTemplate(DEMO_TEMPLATE);
        expect(room.grab('nope', 'alice')).toEqual({ ok: false, code: 'not_found' });
    });
});

describe('TokenBucket', () => {
    it('limits bursts and refills over time', () => {
        const bucket = new TokenBucket(3, 1, 0);
        expect([bucket.take(0), bucket.take(0), bucket.take(0), bucket.take(0)]).toEqual([
            true,
            true,
            true,
            false,
        ]);
        expect(bucket.take(1000)).toBe(true);
        expect(bucket.take(1000)).toBe(false);
    });
});
