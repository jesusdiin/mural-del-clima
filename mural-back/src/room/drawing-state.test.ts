import { describe, expect, it } from 'vitest';
import { DEMO_TEMPLATE } from '@mural/shared';
import { DrawingState, type CardLookup } from './drawing-state';
import { RoomState } from './room-state';

const LIMITS = { maxStrokePoints: 10, maxRoomPoints: 25, maxConnections: 2, maxStickers: 2 };

/** Two fake cards: A covers x<100, B covers x>=200; the gap in between is paper. */
const cardAt: CardLookup = (x) => (x < 100 ? 'A' : x >= 200 ? 'B' : null);

function draw(ink: DrawingState, id: string, pts: number[], by = 'alice') {
    const [x = 0, y = 0, ...rest] = pts;
    const started = ink.start(by, id, 'marker', '#112233', x, y);
    if (!started.ok) return started;
    if (rest.length) ink.append(by, id, rest);
    return ink.end(by, id, cardAt);
}

describe('DrawingState', () => {
    it('commits a stroke drawn on the paper', () => {
        const ink = new DrawingState(undefined, LIMITS);
        const r = draw(ink, 's1', [120, 0, 150, 10, 180, 20]);
        expect(r).toMatchObject({ ok: true, kind: 'stroke' });
        expect(ink.snapshot().strokes[0]?.points).toEqual([120, 0, 150, 10, 180, 20]);
        expect(ink.usedPoints).toBe(3);
    });

    it('turns a stroke from one card to another into a connection', () => {
        const ink = new DrawingState(undefined, LIMITS);
        const r = draw(ink, 's1', [50, 0, 150, 0, 250, 0]);
        expect(r).toMatchObject({
            ok: true,
            kind: 'connection',
            connection: { from: 'A', to: 'B', color: '#112233' },
            fromStroke: 's1',
        });
        expect(ink.snapshot()).toMatchObject({
            strokes: [],
            connections: [{ from: 'A', to: 'B' }],
        });
        expect(ink.usedPoints).toBe(0); // connections carry no points
    });

    it('keeps a stroke that starts and ends on the same card', () => {
        const ink = new DrawingState(undefined, LIMITS);
        expect(draw(ink, 's1', [10, 0, 90, 0])).toMatchObject({ kind: 'stroke' });
    });

    it('discards duplicate connections but allows the reverse direction', () => {
        const ink = new DrawingState(undefined, LIMITS);
        draw(ink, 's1', [50, 0, 250, 0]);
        expect(draw(ink, 's2', [60, 0, 260, 0])).toMatchObject({ kind: 'discarded' });
        expect(draw(ink, 's3', [250, 0, 50, 0])).toMatchObject({
            kind: 'connection',
            connection: { from: 'B', to: 'A' },
        });
        expect(ink.snapshot().connections).toHaveLength(2);
    });

    it('discards single-point strokes', () => {
        const ink = new DrawingState(undefined, LIMITS);
        expect(draw(ink, 's1', [120, 0])).toMatchObject({ kind: 'discarded' });
        expect(ink.usedPoints).toBe(0);
    });

    it('only lets the owner extend or finish a stroke', () => {
        const ink = new DrawingState(undefined, LIMITS);
        ink.start('alice', 's1', 'crayon', '#112233', 0, 0);
        expect(ink.append('bob', 's1', [1, 1])).toEqual({ ok: false, code: 'not_owner' });
        expect(ink.end('bob', 's1', cardAt)).toEqual({ ok: false, code: 'not_owner' });
        expect(ink.append('alice', 'nope', [1, 1])).toEqual({ ok: false, code: 'not_found' });
    });

    it('rejects reused stroke ids', () => {
        const ink = new DrawingState(undefined, LIMITS);
        draw(ink, 's1', [120, 0, 130, 0]);
        expect(ink.start('bob', 's1', 'marker', '#112233', 0, 0)).toEqual({
            ok: false,
            code: 'bad_message',
        });
    });

    it('trims strokes to the per-stroke limit', () => {
        const ink = new DrawingState(undefined, LIMITS);
        ink.start('alice', 's1', 'marker', '#112233', 120, 0);
        const r = ink.append(
            'alice',
            's1',
            Array.from({ length: 30 }, (_, i) => 120 + i),
        );
        expect(r.ok && r.points.length).toBe(18); // 9 more points to reach 10
        expect(ink.append('alice', 's1', [1, 1])).toEqual({ ok: false, code: 'limit_reached' });
    });

    it('enforces the room-wide point budget', () => {
        const ink = new DrawingState(undefined, LIMITS);
        draw(
            ink,
            's1',
            Array.from({ length: 20 }, () => 150),
        ); // 10 points
        draw(
            ink,
            's2',
            Array.from({ length: 20 }, () => 150),
        ); // 10 points
        const r = draw(
            ink,
            's3',
            Array.from({ length: 20 }, () => 150),
        );
        // Only 5 points of budget left: the stroke is trimmed, then the room is full.
        expect(r).toMatchObject({ kind: 'stroke' });
        expect(ink.usedPoints).toBe(25);
        expect(ink.start('alice', 's4', 'marker', '#112233', 150, 0)).toEqual({
            ok: false,
            code: 'limit_reached',
        });
        ink.removeStroke('s1');
        expect(ink.start('alice', 's4', 'marker', '#112233', 150, 0).ok).toBe(true);
    });

    it('drops unfinished strokes on disconnect or when the same person starts another', () => {
        const ink = new DrawingState(undefined, LIMITS);
        ink.start('alice', 's1', 'marker', '#112233', 0, 0);
        const second = ink.start('alice', 's2', 'marker', '#112233', 0, 0);
        expect(second.ok && second.discarded).toEqual(['s1']);
        expect(ink.discardAllBy('alice')).toEqual(['s2']);
        expect(ink.usedPoints).toBe(0);
    });

    it('removes strokes and connections', () => {
        const ink = new DrawingState(undefined, LIMITS);
        draw(ink, 's1', [120, 0, 130, 0]);
        draw(ink, 'c1', [50, 0, 250, 0]);
        expect(ink.removeStroke('s1')).toBe(true);
        expect(ink.removeConnection('c1')).toBe(true);
        expect(ink.removeConnection('c1')).toBe(false);
        expect(ink.snapshot()).toEqual({ strokes: [], connections: [], stickers: [] });
    });

    it('restores from a snapshot including the point budget', () => {
        const ink = new DrawingState(undefined, LIMITS);
        draw(ink, 's1', [120, 0, 130, 0, 140, 0]);
        draw(ink, 'c1', [50, 0, 250, 0]);
        const restored = new DrawingState(ink.snapshot(), LIMITS);
        expect(restored.snapshot()).toEqual(ink.snapshot());
        expect(restored.usedPoints).toBe(3);
    });
});

describe('RoomState.cardAt', () => {
    it('returns the top-most released card under a point', () => {
        const room = RoomState.create(DEMO_TEMPLATE);
        const r = room.releaseBatch(0);
        if (!r.ok) throw new Error('release failed');
        // The first card of a batch lies on top of the pile.
        const [top, second] = r.cards;
        if (!top || !second) throw new Error('missing cards');
        expect(top.z).toBeGreaterThan(second.z);
        // Where the fanned cards overlap, the higher z wins.
        expect(room.cardAt(second.x - 20, second.y)).toBe(top.id);
        expect(room.cardAt(10, 2400)).toBeNull();
    });
});

describe('DrawingState stickers and layers', () => {
    it('stacks strokes and stickers in placement order; a dropped sticker goes on top', () => {
        const ink = new DrawingState(undefined, LIMITS);
        draw(ink, 's1', [120, 0, 150, 10]);
        const a = ink.addSticker('bob', 'k1', 'hxnf-logo', 10, 20, 1, 0);
        draw(ink, 's2', [120, 30, 150, 40]);
        expect(a.ok).toBe(true);
        const z = (id: string) =>
            [...ink.snapshot().strokes, ...ink.snapshot().stickers].find((o) => o.id === id)?.z ??
            -1;
        expect(z('s1')).toBeLessThan(z('k1'));
        expect(z('k1')).toBeLessThan(z('s2'));
        ink.moveSticker('k1', 30, 40, false);
        expect(z('k1')).toBeLessThan(z('s2'));
        ink.moveSticker('k1', 30, 40, true);
        expect(z('k1')).toBeGreaterThan(z('s2'));
    });

    it('limits, clamps and removes stickers', () => {
        const ink = new DrawingState(undefined, LIMITS);
        expect(ink.addSticker('bob', 'k1', 'a', -50, 99999, 99, 0)).toMatchObject({
            ok: true,
            sticker: { x: 0, scale: 4 },
        });
        expect(ink.addSticker('bob', 'k1', 'a', 0, 0, 1, 0)).toMatchObject({ ok: false });
        ink.addSticker('bob', 'k2', 'a', 0, 0, 1, 0);
        expect(ink.addSticker('bob', 'k3', 'a', 0, 0, 1, 0)).toEqual({
            ok: false,
            code: 'limit_reached',
        });
        expect(ink.removeSticker('k1')).toBe(true);
        expect(ink.removeSticker('k1')).toBe(false);
        const restored = new DrawingState(ink.snapshot(), LIMITS);
        expect(restored.snapshot().stickers.map((s) => s.id)).toEqual(['k2']);
    });
});

describe('RoomState flip and resize', () => {
    it('deals face up at scale 1, flips and resizes within bounds', () => {
        const room = RoomState.create(DEMO_TEMPLATE);
        const dealt = room.releaseBatch(0);
        const card = dealt.ok ? dealt.cards[0] : undefined;
        expect(card).toMatchObject({ flipped: false, scale: 1 });
        const id = card?.id ?? '';
        expect(room.flip(id, 'a')).toMatchObject({ ok: true, card: { flipped: true } });
        expect(room.resize(id, 'a', 10)).toMatchObject({ ok: true, card: { scale: 2.5 } });
        expect(room.resize(id, 'a', 0.1)).toMatchObject({ ok: true, card: { scale: 0.6 } });
        room.grab(id, 'b');
        expect(room.flip(id, 'a')).toEqual({ ok: false, code: 'locked' });
    });

    it('rotates a card unless someone else holds it', () => {
        const room = RoomState.create(DEMO_TEMPLATE);
        const dealt = room.releaseBatch(0);
        const id = dealt.ok ? (dealt.cards[0]?.id ?? '') : '';
        const r = room.rotate(id, 'a', 0.5);
        expect(r.ok && r.card.rotation).toBeCloseTo(0.5);
        room.grab(id, 'b');
        expect(room.rotate(id, 'a', 1)).toEqual({ ok: false, code: 'locked' });
        expect(room.rotate('nope', 'a', 1)).toEqual({ ok: false, code: 'not_found' });
    });
});

describe('DrawingState sticker transform and stroke size', () => {
    it('resizes and turns a sticker in place, clamping the scale', () => {
        const ink = new DrawingState(undefined, LIMITS);
        ink.addSticker('a', 'k1', 'hxnf-logo', 10, 20, 1, 0);
        const before = ink.snapshot().stickers[0]?.z;
        const r = ink.transformSticker('k1', 99, 0.7);
        expect(r).toMatchObject({ ok: true, sticker: { scale: 4, rotation: 0.7, z: before } });
        expect(ink.transformSticker('missing', 1, 0)).toEqual({ ok: false, code: 'not_found' });
    });

    it('keeps the stroke size through commit', () => {
        const ink = new DrawingState(undefined, LIMITS);
        const started = ink.start('a', 's1', 'highlighter', '#e0fa49', 0, 0, 2);
        expect(started).toMatchObject({ ok: true, stroke: { size: 2, tool: 'highlighter' } });
        ink.append('a', 's1', [10, 10]);
        ink.end('a', 's1', () => null);
        expect(ink.snapshot().strokes[0]?.size).toBe(2);
    });
});
