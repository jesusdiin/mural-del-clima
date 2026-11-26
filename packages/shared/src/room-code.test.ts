import { describe, expect, it } from 'vitest';
import { generateRoomCode, parseRoomCode, ROOM_CODE_LENGTH } from './room-code';

describe('room codes', () => {
    it('generates valid codes', () => {
        for (let i = 0; i < 100; i++) {
            const code = generateRoomCode();
            expect(code).toHaveLength(ROOM_CODE_LENGTH);
            expect(parseRoomCode(code)).toBe(code);
        }
    });

    it('normalises case and whitespace', () => {
        expect(parseRoomCode(' abc234 ')).toBe('ABC234');
    });

    it('rejects ambiguous or malformed codes', () => {
        expect(parseRoomCode('ABC10O')).toBeNull();
        expect(parseRoomCode('ABC')).toBeNull();
        expect(parseRoomCode(42)).toBeNull();
    });
});
