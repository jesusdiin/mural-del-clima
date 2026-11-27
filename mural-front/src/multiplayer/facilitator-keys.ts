import { z } from 'zod';
import type { RoomCode } from '@mural/shared';

const PREFIX = 'mural:facilitator:';
const keySchema = z.string().regex(/^[A-Za-z0-9_-]{20,64}$/);

/**
 * Facilitator keys are stored per room in localStorage, so the facilitator keeps the role
 * across reloads. The server is the one that validates them; this is only a convenience.
 */
export function saveFacilitatorKey(code: RoomCode, key: string): void {
    if (keySchema.safeParse(key).success) localStorage.setItem(PREFIX + code, key);
}

export function loadFacilitatorKey(code: RoomCode): string | undefined {
    const parsed = keySchema.safeParse(localStorage.getItem(PREFIX + code));
    return parsed.success ? parsed.data : undefined;
}
