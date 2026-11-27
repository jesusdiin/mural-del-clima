import {
    batchCount,
    CARD_SCALE,
    cardContainsPoint,
    cardsOfBatch,
    clampToMural,
    MURAL_BOUNDS,
    type CardState,
    type ErrorCode,
    type MuralTemplate,
} from '@mural/shared';

export type CommandResult = { ok: true; card: CardState } | { ok: false; code: ErrorCode };
export type BatchResult =
    { ok: true; batch: number; cards: CardState[] } | { ok: false; code: ErrorCode };

/** Persisted form of a room. Locks are never persisted. */
export interface RoomSnapshot {
    releasedBatches: number;
    cards: CardState[];
}

/** Dealing area: one slot per batch in a column along the left edge of the mural. */
const DEAL = { x: 340, top: 320, slotHeight: 560, fanX: 46, fanY: 14, fanRotation: 0.03 } as const;

/** Where card `index` of batch `batch` lands when the batch is released. */
export function dealPosition(
    batch: number,
    index: number,
    total: number,
): { x: number; y: number; rotation: number } {
    const centred = index - (total - 1) / 2;
    return {
        x: DEAL.x + index * DEAL.fanX,
        y: Math.min(DEAL.top + batch * DEAL.slotHeight + index * DEAL.fanY, MURAL_BOUNDS.height),
        rotation: centred * DEAL.fanRotation,
    };
}

/**
 * Authoritative state of a room: which batches are out and where every released card is.
 * Pure and synchronous so it can be unit tested without a Durable Object.
 * Unreleased cards are not in `cards` at all, so they cannot be grabbed or leaked.
 */
export class RoomState {
    private readonly cards = new Map<string, CardState>();
    private topZ = 0;
    private released: number;
    readonly batchCount: number;
    seq = 0;

    private constructor(
        private readonly template: MuralTemplate,
        snapshot: RoomSnapshot,
    ) {
        this.batchCount = batchCount(template);
        this.released = Math.min(snapshot.releasedBatches, this.batchCount);
        const known = new Set(template.cards.map((c) => c.id));
        for (const card of snapshot.cards) {
            // Snapshots from an older template (or before flip/scale existed) are normalised.
            if (!known.has(card.id)) continue;
            this.cards.set(card.id, {
                ...card,
                lockedBy: null,
                flipped: card.flipped ?? false,
                scale: clampScale(card.scale ?? 1),
            });
            this.topZ = Math.max(this.topZ, card.z);
        }
    }

    /** A fresh room: empty mural, nothing released. */
    static create(template: MuralTemplate): RoomState {
        return new RoomState(template, { releasedBatches: 0, cards: [] });
    }

    /** Restores persisted state; locks never survive a restart. */
    static fromSnapshot(template: MuralTemplate, snapshot: RoomSnapshot): RoomState {
        return new RoomState(template, snapshot);
    }

    get releasedBatches(): number {
        return this.released;
    }

    snapshot(): RoomSnapshot {
        return {
            releasedBatches: this.released,
            cards: [...this.cards.values()].map((card) => ({ ...card })),
        };
    }

    cardList(): CardState[] {
        return this.snapshot().cards;
    }

    /** Releases the next batch. Batches go out strictly in order. */
    releaseBatch(batch: number): BatchResult {
        if (batch >= this.batchCount) return { ok: false, code: 'not_found' };
        if (batch !== this.released) return { ok: false, code: 'out_of_order' };

        const templateCards = cardsOfBatch(this.template, batch);
        const base = this.topZ;
        this.topZ += templateCards.length;
        const cards = templateCards.map((tc, i) => {
            const card: CardState = {
                id: tc.id,
                ...dealPosition(batch, i, templateCards.length),
                // The first card of the batch lies on top of the pile.
                z: base + templateCards.length - i,
                lockedBy: null,
                // The guide deals picture side up ("sin darles la vuelta").
                flipped: false,
                scale: 1,
            };
            this.cards.set(card.id, card);
            return { ...card };
        });
        this.released++;
        this.seq++;
        return { ok: true, batch, cards };
    }

    /** Top-most released card under a point (highest z wins), or null. */
    cardAt(x: number, y: number): string | null {
        let best: CardState | null = null;
        for (const card of this.cards.values()) {
            if (cardContainsPoint(card, x, y) && (!best || card.z > best.z)) best = card;
        }
        return best?.id ?? null;
    }

    grab(cardId: string, by: string): CommandResult {
        const card = this.cards.get(cardId);
        if (!card) return { ok: false, code: 'not_found' };
        if (card.lockedBy && card.lockedBy !== by) return { ok: false, code: 'locked' };
        card.lockedBy = by;
        card.z = ++this.topZ;
        return this.changed(card);
    }

    move(cardId: string, by: string, x: number, y: number): CommandResult {
        const card = this.ownedCard(cardId, by);
        if ('code' in card) return card;
        Object.assign(card, clampToMural(x, y));
        return this.changed(card);
    }

    release(cardId: string, by: string, x: number, y: number, rotation: number): CommandResult {
        const card = this.ownedCard(cardId, by);
        if ('code' in card) return card;
        Object.assign(card, clampToMural(x, y));
        card.rotation = normaliseRotation(rotation);
        card.lockedBy = null;
        return this.changed(card);
    }

    /** Turns a card over. Anyone may, unless someone else is holding it. */
    flip(cardId: string, by: string): CommandResult {
        const card = this.cards.get(cardId);
        if (!card) return { ok: false, code: 'not_found' };
        if (card.lockedBy && card.lockedBy !== by) return { ok: false, code: 'locked' };
        card.flipped = !card.flipped;
        card.z = ++this.topZ;
        return this.changed(card);
    }

    /** Enlarges or shrinks a card on the mural, within CARD_SCALE. */
    resize(cardId: string, by: string, scale: number): CommandResult {
        const card = this.cards.get(cardId);
        if (!card) return { ok: false, code: 'not_found' };
        if (card.lockedBy && card.lockedBy !== by) return { ok: false, code: 'locked' };
        card.scale = clampScale(scale);
        card.z = ++this.topZ;
        return this.changed(card);
    }

    /** Rotates a card on the table. Anyone may, unless someone else is holding it. */
    rotate(cardId: string, by: string, rotation: number): CommandResult {
        const card = this.cards.get(cardId);
        if (!card) return { ok: false, code: 'not_found' };
        if (card.lockedBy && card.lockedBy !== by) return { ok: false, code: 'locked' };
        card.rotation = normaliseRotation(rotation);
        return this.changed(card);
    }

    /** Frees every card held by a participant (e.g. on disconnect). */
    releaseAllBy(by: string): CardState[] {
        const released: CardState[] = [];
        for (const card of this.cards.values()) {
            if (card.lockedBy === by) {
                card.lockedBy = null;
                released.push(this.changed(card).card);
            }
        }
        return released;
    }

    private ownedCard(cardId: string, by: string): CardState | { ok: false; code: ErrorCode } {
        const card = this.cards.get(cardId);
        if (!card) return { ok: false, code: 'not_found' };
        if (card.lockedBy !== by) return { ok: false, code: 'not_owner' };
        return card;
    }

    private changed(card: CardState): { ok: true; card: CardState } {
        this.seq++;
        return { ok: true, card: { ...card } };
    }
}

function clampScale(scale: number): number {
    const s = Number.isFinite(scale) ? scale : 1;
    return Math.round(Math.min(Math.max(s, CARD_SCALE.min), CARD_SCALE.max) * 100) / 100;
}

function normaliseRotation(rad: number): number {
    const full = Math.PI * 2;
    return ((rad % full) + full) % full;
}
