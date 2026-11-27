import { describe, expect, it } from 'vitest';
import { DEMO_TEMPLATE } from '@mural/shared';
import { DrawingState, type CardLookup } from './drawing-state';
import { RoomState } from './room-state';

const LIMITS = { maxStrokePoints: 10, maxRoomPoints: 25, maxConnections: 2 };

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
        expect(ink.snapshot()).toEqual({ strokes: [], connections: [] });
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
        const [bottom, , , , top] = r.cards;
        if (!bottom || !top) throw new Error('missing cards');
        // The fanned stack overlaps: its centre point is covered by every card; top wins.
        expect(room.cardAt(top.x, top.y)).toBe(top.id);
        expect(room.cardAt(10, 2400)).toBeNull();
    });
});
