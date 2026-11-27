import { z } from 'zod';

/** World-space size of the mural surface, in mural units (≈ px at zoom 1). */
export const MURAL_BOUNDS = { width: 4000, height: 2500 } as const;

export const LIMITS = {
    /** Max raw WebSocket message size accepted by the server, in bytes. */
    maxMessageBytes: 4096,
    maxNameLength: 32,
    maxIdLength: 64,
    /** Max participants per room in this phase. */
    maxParticipants: 40,
    /** Ink: points per stroke, per message, and the room-wide budget (keeps snapshots small). */
    maxStrokePoints: 1000,
    maxPointsPerMessage: 60,
    maxRoomPoints: 60_000,
    maxConnections: 500,
} as const;

/** Card size in mural units. Cards are positioned by their centre. */
export const CARD_SIZE = { width: 200, height: 260 } as const;

export const idSchema = z
    .string()
    .min(1)
    .max(LIMITS.maxIdLength)
    .regex(/^[A-Za-z0-9_-]+$/);

export const coordSchema = z.number().finite();

export const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const participantNameSchema = z.string().trim().min(1).max(LIMITS.maxNameLength);

/** Placement state of a card on the mural. Content lives in the template, not here. */
export const cardStateSchema = z.object({
    id: idSchema,
    x: coordSchema,
    y: coordSchema,
    rotation: coordSchema,
    z: z.number().int().nonnegative(),
    lockedBy: idSchema.nullable(),
});
export type CardState = z.infer<typeof cardStateSchema>;

export const roleSchema = z.enum(['facilitator', 'participant']);
export type Role = z.infer<typeof roleSchema>;

/** Role is always assigned by the server, never taken from the client. */
export const participantSchema = z.object({
    id: idSchema,
    name: participantNameSchema,
    color: colorSchema,
    role: roleSchema,
});
export type Participant = z.infer<typeof participantSchema>;

export function clampToMural(x: number, y: number): { x: number; y: number } {
    return {
        x: Math.min(Math.max(x, 0), MURAL_BOUNDS.width),
        y: Math.min(Math.max(y, 0), MURAL_BOUNDS.height),
    };
}

/** True if (x, y) falls inside the card, taking its rotation around the centre into account. */
export function cardContainsPoint(
    card: Pick<CardState, 'x' | 'y' | 'rotation'>,
    x: number,
    y: number,
): boolean {
    const dx = x - card.x;
    const dy = y - card.y;
    const cos = Math.cos(-card.rotation);
    const sin = Math.sin(-card.rotation);
    const localX = dx * cos - dy * sin;
    const localY = dx * sin + dy * cos;
    return Math.abs(localX) <= CARD_SIZE.width / 2 && Math.abs(localY) <= CARD_SIZE.height / 2;
}
