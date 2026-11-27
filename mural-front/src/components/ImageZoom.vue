<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Minus, Plus, RotateCcw, X } from '@lucide/vue';

/** Full-screen image viewer with zoom (wheel, buttons, +/-) and drag to pan. */
const props = defineProps<{ src: string | null; alt: string }>();
const emit = defineEmits<{ close: [] }>();

const scale = ref(1);
const offset = ref({ x: 0, y: 0 });
let dragging: { x: number; y: number } | null = null;

watch(
    () => props.src,
    () => reset(),
);

function reset(): void {
    scale.value = 1;
    offset.value = { x: 0, y: 0 };
}

function zoom(factor: number): void {
    scale.value = Math.min(Math.max(scale.value * factor, 1), 6);
    if (scale.value === 1) offset.value = { x: 0, y: 0 };
}

function onWheel(e: WheelEvent): void {
    e.preventDefault();
    zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15);
}

function onDown(e: PointerEvent): void {
    dragging = { x: e.clientX - offset.value.x, y: e.clientY - offset.value.y };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
}

function onMove(e: PointerEvent): void {
    if (!dragging) return;
    offset.value = { x: e.clientX - dragging.x, y: e.clientY - dragging.y };
}

function onUp(): void {
    dragging = null;
}

function onKey(e: KeyboardEvent): void {
    if (!props.src) return;
    if (e.key === 'Escape') emit('close');
    else if (e.key === '+' || e.key === '=') zoom(1.25);
    else if (e.key === '-') zoom(1 / 1.25);
    else if (e.key === '0') reset();
    else return;
    e.stopImmediatePropagation();
    e.preventDefault();
}

onMounted(() => window.addEventListener('keydown', onKey, true));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true));
</script>

<template>
    <div
        v-if="src"
        class="fixed inset-0 z-50 flex flex-col bg-black/90"
        role="dialog"
        :aria-label="alt"
        data-testid="image-zoom"
    >
        <div class="flex items-center justify-end gap-1 p-3">
            <div class="hud-panel flex items-center gap-1 p-1">
                <button type="button" class="hx-icon" aria-label="Alejar" @click="zoom(1 / 1.25)">
                    <Minus class="size-5" />
                </button>
                <span class="w-12 text-center text-sm font-semibold tabular-nums"
                    >{{ Math.round(scale * 100) }}%</span
                >
                <button type="button" class="hx-icon" aria-label="Acercar" @click="zoom(1.25)">
                    <Plus class="size-5" />
                </button>
                <button type="button" class="hx-icon" aria-label="Restablecer" @click="reset">
                    <RotateCcw class="size-5" />
                </button>
                <button type="button" class="hx-icon" aria-label="Cerrar" @click="emit('close')">
                    <X class="size-5" />
                </button>
            </div>
        </div>
        <div
            class="relative min-h-0 flex-1 touch-none overflow-hidden"
            :class="scale > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'"
            @wheel="onWheel"
            @pointerdown="onDown"
            @pointermove="onMove"
            @pointerup="onUp"
            @pointercancel="onUp"
            @dblclick="scale > 1 ? reset() : zoom(2.5)"
        >
            <img
                :src="src"
                :alt="alt"
                draggable="false"
                class="absolute inset-0 m-auto max-h-full max-w-full select-none"
                :style="{
                    transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
                    transition: dragging ? 'none' : 'transform 0.12s ease-out',
                }"
            />
        </div>
        <p class="p-2 text-center text-xs text-white/70">
            Rueda o +/− para hacer zoom · arrastra para moverte · doble clic para acercar · Esc para
            cerrar
        </p>
    </div>
</template>
