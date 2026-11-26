import { z } from 'zod';

/** Uppercase alphabet without ambiguous characters (0/O, 1/I/L). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;

export const roomCodeSchema = z
    .string()
    .trim()
    .toUpperCase()
    .regex(new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`), 'Invalid room code');

export type RoomCode = z.infer<typeof roomCodeSchema>;

/** Generates a room code using a CSPRNG (Web Crypto, available in browsers, Workers and Node). */
export function generateRoomCode(): RoomCode {
    const bytes = new Uint8Array(ROOM_CODE_LENGTH);
    crypto.getRandomValues(bytes);
    let code = '';
    for (const byte of bytes) {
        code += ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length];
    }
    return code;
}

export function parseRoomCode(input: unknown): RoomCode | null {
    const result = roomCodeSchema.safeParse(input);
    return result.success ? result.data : null;
}
