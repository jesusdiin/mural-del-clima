import { z } from 'zod';
import { roomCodeSchema, type RoomCode } from '@mural/shared';
import { realtimeHttpBase } from './config';
import { saveFacilitatorKey } from './facilitator-keys';

const createRoomResponse = z.object({ code: roomCodeSchema, facilitatorKey: z.string().min(20) });

export class RoomsApiError extends Error {}

/** Creates a room; the caller becomes its facilitator (the key is stored locally). */
export async function createRoom(): Promise<RoomCode> {
    const res = await fetch(`${realtimeHttpBase()}/api/rooms`, { method: 'POST' });
    if (!res.ok) throw new RoomsApiError(`Could not create room (${res.status})`);
    const parsed = createRoomResponse.safeParse(await res.json());
    if (!parsed.success) throw new RoomsApiError('Unexpected response from server');
    saveFacilitatorKey(parsed.data.code, parsed.data.facilitatorKey);
    return parsed.data.code;
}

export async function roomExists(code: RoomCode): Promise<boolean> {
    const res = await fetch(`${realtimeHttpBase()}/api/rooms/${code}`);
    if (res.status === 404) return false;
    if (!res.ok) throw new RoomsApiError(`Could not check room (${res.status})`);
    return true;
}
