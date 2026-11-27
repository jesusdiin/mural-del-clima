<script setup lang="ts">
import { computed } from 'vue';
import { storeToRefs } from 'pinia';
import { Expand, Minus, Plus, RefreshCcw, RotateCcw, RotateCw, X } from '@lucide/vue';
import { ACTIVE_TEMPLATE, CARD_SCALE } from '@mural/shared';
import { useRoomUiStore } from '@/stores/room-ui';

const emit = defineEmits<{
    flip: [id: string];
    scale: [id: string, scale: number];
    rotate: [id: string, delta: number];
    close: [];
}>();

const ui = useRoomUiStore();
const { selectedCardId, selectedInfo } = storeToRefs(ui);

const card = computed(() => ACTIVE_TEMPLATE.cards.find((c) => c.id === selectedCardId.value));
const scale = computed(() => selectedInfo.value?.scale ?? 1);
const degrees = computed(() => {
    const d = Math.round(((selectedInfo.value?.rotation ?? 0) * 180) / Math.PI) % 360;
    return d < 0 ? d + 360 : d;
});
const STEP = 0.25;
const TURN = Math.PI / 12; // 15°

function resize(delta: number): void {
    if (!selectedCardId.value) return;
    const next = Math.min(Math.max(scale.value + delta, CARD_SCALE.min), CARD_SCALE.max);
    emit('scale', selectedCardId.value, Math.round(next * 100) / 100);
}
</script>

<template>
    <div
        v-if="card && selectedCardId"
        class="hud-panel pointer-events-auto absolute bottom-20 left-1/2 flex -translate-x-1/2 items-center gap-1 p-1.5"
        data-testid="card-actions"
        role="toolbar"
        :aria-label="`Carta ${card.number}: ${card.title}`"
    >
        <span class="flex max-w-52 items-center gap-2 truncate px-2 text-sm font-semibold">
            <span class="rounded bg-hx-lime px-1.5 font-bold text-black">{{
                String(card.number).padStart(2, '0')
            }}</span>
            <span class="truncate">{{ card.title }}</span>
        </span>
        <button
            type="button"
            class="hx-btn"
            data-testid="card-expand"
            title="Ampliar para leer (solo en tu pantalla)"
            @click="ui.viewerCardId = selectedCardId"
        >
            <Expand class="size-4" /> Ampliar
        </button>
        <button
            type="button"
            class="hx-btn lime"
            data-testid="card-flip"
            title="Voltear en el mural (todos lo ven) · F"
            @click="emit('flip', selectedCardId)"
        >
            <RefreshCcw class="size-4" /> Voltear
        </button>
        <div class="mx-1 flex items-center gap-0.5 rounded-md border border-border px-0.5">
            <button
                type="button"
                class="hx-icon !size-8"
                aria-label="Girar a la izquierda"
                title="Girar a la izquierda · Q"
                data-testid="card-rotate-left"
                @click="emit('rotate', selectedCardId, -TURN)"
            >
                <RotateCcw class="size-4" />
            </button>
            <span class="w-9 text-center text-xs tabular-nums">{{ degrees }}°</span>
            <button
                type="button"
                class="hx-icon !size-8"
                aria-label="Girar a la derecha"
                title="Girar a la derecha · W"
                data-testid="card-rotate-right"
                @click="emit('rotate', selectedCardId, TURN)"
            >
                <RotateCw class="size-4" />
            </button>
        </div>
        <div class="flex items-center gap-0.5 rounded-md border border-border px-0.5">
            <button
                type="button"
                class="hx-icon !size-8"
                aria-label="Hacer más pequeña"
                data-testid="card-smaller"
                :disabled="scale <= CARD_SCALE.min"
                @click="resize(-STEP)"
            >
                <Minus class="size-4" />
            </button>
            <span class="w-11 text-center text-xs tabular-nums" data-testid="card-scale"
                >{{ Math.round(scale * 100) }}%</span
            >
            <button
                type="button"
                class="hx-icon !size-8"
                aria-label="Hacer más grande"
                data-testid="card-bigger"
                :disabled="scale >= CARD_SCALE.max"
                @click="resize(STEP)"
            >
                <Plus class="size-4" />
            </button>
        </div>
        <button type="button" class="hx-icon !size-8" aria-label="Cerrar" @click="emit('close')">
            <X class="size-4" />
        </button>
    </div>
</template>
