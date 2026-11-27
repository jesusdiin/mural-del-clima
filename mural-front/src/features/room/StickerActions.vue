<script setup lang="ts">
import { computed } from 'vue';
import { storeToRefs } from 'pinia';
import { ArrowUpToLine, Pencil, Minus, Plus, RotateCcw, RotateCw, Trash2, X } from '@lucide/vue';
import { STICKER_SCALE } from '@mural/shared';
import { useRoomUiStore } from '@/stores/room-ui';

defineProps<{ isNote: boolean }>();
const emit = defineEmits<{
    transform: [id: string, scale: number, rotation: number];
    raise: [id: string];
    edit: [id: string];
    remove: [id: string];
    close: [];
}>();

const ui = useRoomUiStore();
const { selectedStickerId, stickerInfo } = storeToRefs(ui);

const scale = computed(() => stickerInfo.value?.scale ?? 1);
const rotation = computed(() => stickerInfo.value?.rotation ?? 0);
const TURN = Math.PI / 12;

function round(v: number): number {
    return Math.round(v * 100) / 100;
}

function resize(factor: number): void {
    if (!selectedStickerId.value) return;
    const next = Math.min(Math.max(scale.value * factor, STICKER_SCALE.min), STICKER_SCALE.max);
    emit('transform', selectedStickerId.value, round(next), rotation.value);
}

function turn(delta: number): void {
    if (!selectedStickerId.value) return;
    emit('transform', selectedStickerId.value, scale.value, round(rotation.value + delta));
}
</script>

<template>
    <div
        v-if="selectedStickerId && stickerInfo"
        class="hud-panel pointer-events-auto absolute bottom-20 left-1/2 flex -translate-x-1/2 items-center gap-1 p-1.5"
        data-testid="sticker-actions"
        role="toolbar"
        aria-label="Sticker seleccionado"
    >
        <span class="term-label px-2">{{ isNote ? 'Nota' : 'Sticker' }}</span>
        <button
            type="button"
            class="hx-icon !size-8"
            aria-label="Girar a la izquierda"
            title="Girar a la izquierda · Q"
            @click="turn(-TURN)"
        >
            <RotateCcw class="size-4" />
        </button>
        <button
            type="button"
            class="hx-icon !size-8"
            aria-label="Girar a la derecha"
            title="Girar a la derecha · W"
            @click="turn(TURN)"
        >
            <RotateCw class="size-4" />
        </button>
        <div class="mx-1 flex items-center gap-0.5 rounded-md border border-border px-0.5">
            <button
                type="button"
                class="hx-icon !size-8"
                aria-label="Más pequeño"
                :disabled="scale <= STICKER_SCALE.min"
                @click="resize(1 / 1.2)"
            >
                <Minus class="size-4" />
            </button>
            <span class="w-11 text-center text-xs tabular-nums"
                >{{ Math.round(scale * 100) }}%</span
            >
            <button
                type="button"
                class="hx-icon !size-8"
                aria-label="Más grande"
                :disabled="scale >= STICKER_SCALE.max"
                @click="resize(1.2)"
            >
                <Plus class="size-4" />
            </button>
        </div>
        <button
            v-if="isNote"
            type="button"
            class="hx-btn lime"
            title="Editar texto (doble clic)"
            data-testid="note-edit"
            @click="emit('edit', selectedStickerId)"
        >
            <Pencil class="size-4" /> Editar
        </button>
        <button
            type="button"
            class="hx-btn ghost"
            title="Traer al frente (las cartas siguen arriba)"
            @click="emit('raise', selectedStickerId)"
        >
            <ArrowUpToLine class="size-4" /> Al frente
        </button>
        <button
            type="button"
            class="hx-btn danger"
            title="Quitar sticker · Supr"
            data-testid="sticker-delete"
            @click="emit('remove', selectedStickerId)"
        >
            <Trash2 class="size-4" /> Quitar
        </button>
        <button type="button" class="hx-icon !size-8" aria-label="Cerrar" @click="emit('close')">
            <X class="size-4" />
        </button>
    </div>
</template>
