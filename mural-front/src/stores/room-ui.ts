import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import {
    DEFAULT_CANVAS,
    type Canvas,
    type ErrorCode,
    type Participant,
    type ServerMessageOf,
} from '@mural/shared';
import type { ConnectionStatus } from '@/multiplayer/RoomClient';
import type { SelectionKind } from '@/mural/types';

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
    /** Card selected on the mural (local) and card open in the large viewer (local). */
    const selectedCardId = ref<string | null>(null);
    const viewerCardId = ref<string | null>(null);
    /** Face/size/angle of the selected card, mirrored from the scene for the action bar. */
    const selectedInfo = ref<{ flipped: boolean; scale: number; rotation: number } | null>(null);
    /** Sticker selected on the mural (local), with its size and angle. */
    const selectedStickerId = ref<string | null>(null);
    const stickerInfo = ref<{ scale: number; rotation: number } | null>(null);
    const selectionKind = computed<SelectionKind | null>(() =>
        selectedCardId.value ? 'card' : selectedStickerId.value ? 'sticker' : null,
    );
    /** Post-it / text box being edited (local). */
    const noteEditing = ref<{
        id: string;
        kind: 'note' | 'text';
        text: string;
        color: string;
        x: number;
        y: number;
        width: number;
        zoom: number;
    } | null>(null);
    /** Shared canvas size and paper. */
    const canvas = ref<Canvas>({ ...DEFAULT_CANVAS });
    /** Facilitator guide drawer open. */
    const guideOpen = ref(false);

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
        selectedCardId.value = null;
        viewerCardId.value = null;
        selectedInfo.value = null;
        selectedStickerId.value = null;
        stickerInfo.value = null;
        guideOpen.value = false;
        noteEditing.value = null;
        canvas.value = { ...DEFAULT_CANVAS };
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
        selectedCardId,
        viewerCardId,
        selectedInfo,
        selectedStickerId,
        stickerInfo,
        selectionKind,
        noteEditing,
        canvas,
        guideOpen,
        allReleased,
        reset,
        applySnapshot,
        applyPresence,
        applyBatch,
    };
});
