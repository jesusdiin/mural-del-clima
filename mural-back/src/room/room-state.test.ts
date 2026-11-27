import { describe, expect, it } from 'vitest';
import { DEMO_TEMPLATE, MURAL_BOUNDS } from '@mural/shared';
import { RoomState } from './room-state';
import { TokenBucket } from './rate-limit';

const CARD = 'card-1';

function withFirstBatch(): RoomState {
    const room = RoomState.create(DEMO_TEMPLATE);
    room.releaseBatch(0);
    return room;
}

describe('RoomState batches', () => {
    it('starts with an empty mural', () => {
        const room = RoomState.create(DEMO_TEMPLATE);
        expect(room.cardList()).toHaveLength(0);
        expect(room.releasedBatches).toBe(0);
        expect(room.batchCount).toBe(5);
    });

    it('releases batches in order, each card inside the mural', () => {
        const room = RoomState.create(DEMO_TEMPLATE);
        for (let b = 0; b < 5; b++) {
            const r = room.releaseBatch(b);
            expect(r.ok).toBe(true);
            if (!r.ok) return;
            expect(r.cards).toHaveLength(5);
            for (const c of r.cards) {
                expect(c.x).toBeGreaterThanOrEqual(0);
                expect(c.y).toBeLessThanOrEqual(MURAL_BOUNDS.height);
            }
        }
        expect(room.cardList()).toHaveLength(25);
        expect(room.releasedBatches).toBe(5);
    });

    it('rejects out-of-order, repeated and non-existent batches', () => {
        const room = RoomState.create(DEMO_TEMPLATE);
        expect(room.releaseBatch(1)).toEqual({ ok: false, code: 'out_of_order' });
        room.releaseBatch(0);
        expect(room.releaseBatch(0)).toEqual({ ok: false, code: 'out_of_order' });
        expect(room.releaseBatch(5)).toEqual({ ok: false, code: 'not_found' });
    });

    it('stacks each batch in its own slot', () => {
        const room = RoomState.create(DEMO_TEMPLATE);
        const a = room.releaseBatch(0);
        const b = room.releaseBatch(1);
        if (!a.ok || !b.ok) throw new Error('release failed');
        const maxYa = Math.max(...a.cards.map((c) => c.y));
        const minYb = Math.min(...b.cards.map((c) => c.y));
        expect(minYb - maxYa).toBeGreaterThan(260); // more than a card height apart
    });

    it('treats unreleased cards as non-existent', () => {
        const room = withFirstBatch();
        expect(room.grab('card-6', 'alice')).toEqual({ ok: false, code: 'not_found' });
    });

    it('restores released batches and positions from a snapshot, without locks', () => {
        const room = withFirstBatch();
        room.grab(CARD, 'bob');
        const restored = RoomState.fromSnapshot(DEMO_TEMPLATE, room.snapshot());
        expect(restored.releasedBatches).toBe(1);
        expect(restored.cardList()).toHaveLength(5);
        expect(restored.cardList().every((c) => c.lockedBy === null)).toBe(true);
        expect(restored.releaseBatch(1).ok).toBe(true);
    });
});

describe('RoomState cards', () => {
    it('only the lock owner can move or release a card', () => {
        const room = withFirstBatch();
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
        const room = withFirstBatch();
        room.grab(CARD, 'alice');
        const r = room.move(CARD, 'alice', -500, 1e9);
        expect(r.ok && r.card).toMatchObject({ x: 0, y: MURAL_BOUNDS.height });
    });

    it('brings grabbed cards to the top and bumps seq', () => {
        const room = withFirstBatch();
        const before = room.seq;
        const r = room.grab(CARD, 'alice');
        const maxZ = Math.max(...room.cardList().map((c) => c.z));
        expect(r.ok && r.card.z).toBe(maxZ);
        expect(room.seq).toBe(before + 1);
    });

    it('releases locks on disconnect', () => {
        const room = withFirstBatch();
        room.grab(CARD, 'alice');
        room.grab('card-2', 'alice');
        expect(room.releaseAllBy('alice')).toHaveLength(2);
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
