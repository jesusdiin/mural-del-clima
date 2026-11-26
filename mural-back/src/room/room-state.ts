import {
    clampToMural,
    MURAL_BOUNDS,
    type CardState,
    type ErrorCode,
    type MuralTemplate,
} from '@mural/shared';

export type CommandResult = { ok: true; card: CardState } | { ok: false; code: ErrorCode };

/**
 * Authoritative card state of a room. Pure and synchronous so it can be unit tested
 * without a Durable Object. The server class owns I/O; this class owns the rules.
 */
export class RoomState {
    private readonly cards = new Map<string, CardState>();
    private topZ = 0;
    seq = 0;

    private constructor(cards: CardState[]) {
        for (const card of cards) {
            this.cards.set(card.id, { ...card });
            this.topZ = Math.max(this.topZ, card.z);
        }
    }

    /** Lays the template cards out in a loose grid near the centre of the mural. */
    static fromTemplate(template: MuralTemplate): RoomState {
        const cols = 4;
        const gapX = 260;
        const gapY = 340;
        const originX = MURAL_BOUNDS.width / 2 - ((cols - 1) * gapX) / 2;
        const originY = MURAL_BOUNDS.height / 2 - gapY / 2;
        const cards = template.cards.map((card, i) => ({
            id: card.id,
            x: originX + (i % cols) * gapX,
            y: originY + Math.floor(i / cols) * gapY,
            rotation: 0,
            z: i,
            lockedBy: null,
        }));
        return new RoomState(cards);
    }

    /** Restores persisted placement; locks never survive a restart. */
    static fromSnapshot(cards: CardState[]): RoomState {
        return new RoomState(cards.map((card) => ({ ...card, lockedBy: null })));
    }

    snapshot(): CardState[] {
        return [...this.cards.values()].map((card) => ({ ...card }));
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

function normaliseRotation(rad: number): number {
    const full = Math.PI * 2;
    return ((rad % full) + full) % full;
}
