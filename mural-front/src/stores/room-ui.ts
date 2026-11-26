import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { ErrorCode, Participant, ServerMessageOf } from '@mural/shared';
import type { ConnectionStatus } from '@/multiplayer/RoomClient';

/**
 * UI mirror of the room for the HUD. NOT the source of truth: the server is, and the
 * mural engine holds the scene. Only what Vue components need to render lives here.
 */
export const useRoomUiStore = defineStore('room-ui', () => {
    const code = ref<string | null>(null);
    const status = ref<ConnectionStatus>('connecting');
    const selfId = ref<string | null>(null);
    const participants = ref<Participant[]>([]);
    const lastError = ref<ErrorCode | null>(null);

    const others = computed(() => participants.value.filter((p) => p.id !== selfId.value));

    function reset(roomCode: string): void {
        code.value = roomCode;
        status.value = 'connecting';
        selfId.value = null;
        participants.value = [];
        lastError.value = null;
    }

    function applySnapshot(m: ServerMessageOf<'room:state'>): void {
        selfId.value = m.selfId;
        participants.value = m.participants;
    }

    function applyPresence(m: ServerMessageOf<'room:presence'>): void {
        const rest = participants.value.filter((p) => p.id !== m.participant.id);
        participants.value = m.event === 'left' ? rest : [...rest, m.participant];
    }

    return {
        code,
        status,
        selfId,
        participants,
        others,
        lastError,
        reset,
        applySnapshot,
        applyPresence,
    };
});
