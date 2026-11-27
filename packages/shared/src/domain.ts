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
} as const;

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
