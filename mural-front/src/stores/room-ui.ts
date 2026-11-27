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
    const releasedBatches = ref(0);
    const batchCount = ref(0);

    const others = computed(() => participants.value.filter((p) => p.id !== selfId.value));
    const self = computed(() => participants.value.find((p) => p.id === selfId.value) ?? null);
    /** Display only: the server re-checks the role on every facilitator action. */
    const isFacilitator = computed(() => self.value?.role === 'facilitator');
    const facilitator = computed(
        () => participants.value.find((p) => p.role === 'facilitator') ?? null,
    );
    const allReleased = computed(
        () => batchCount.value > 0 && releasedBatches.value >= batchCount.value,
    );

    function reset(roomCode: string): void {
        code.value = roomCode;
        status.value = 'connecting';
        selfId.value = null;
        participants.value = [];
        lastError.value = null;
        releasedBatches.value = 0;
        batchCount.value = 0;
    }

    function applySnapshot(m: ServerMessageOf<'room:state'>): void {
        selfId.value = m.selfId;
        participants.value = m.participants;
        releasedBatches.value = m.releasedBatches;
        batchCount.value = m.batchCount;
    }

    function applyPresence(m: ServerMessageOf<'room:presence'>): void {
        const rest = participants.value.filter((p) => p.id !== m.participant.id);
        participants.value = m.event === 'left' ? rest : [...rest, m.participant];
    }

    function applyBatch(m: ServerMessageOf<'batch:released'>): void {
        releasedBatches.value = Math.max(releasedBatches.value, m.batch + 1);
    }

    return {
        code,
        status,
        selfId,
        participants,
        others,
        self,
        isFacilitator,
        facilitator,
        lastError,
        releasedBatches,
        batchCount,
        allReleased,
        reset,
        applySnapshot,
        applyPresence,
        applyBatch,
    };
});
