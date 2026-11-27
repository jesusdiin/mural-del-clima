<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { X } from '@lucide/vue';
import { MURAL_BOUNDS, type Canvas, type Paper } from '@mural/shared';
import { useRoomUiStore } from '@/stores/room-ui';

const emit = defineEmits<{ apply: [canvas: Canvas]; close: [] }>();
const ui = useRoomUiStore();
const { canvas } = storeToRefs(ui);

const PRESETS = [
    { label: 'Grande', width: 6000, height: 3600 },
    { label: 'Mediano', width: 4500, height: 2700 },
    { label: 'Pequeño', width: 3000, height: 1800 },
    { label: 'Cuadrado', width: 3600, height: 3600 },
    { label: 'Vertical', width: 2400, height: 3600 },
];
const PAPERS: Array<{ id: Paper; label: string; swatch: string }> = [
    { id: 'kraft', label: 'Kraft', swatch: '#c4a073' },
    { id: 'beige', label: 'Beige', swatch: '#faf5e1' },
    { id: 'white', label: 'Blanco', swatch: '#ffffff' },
    {
        id: 'grid',
        label: 'Cuadrícula',
        swatch: 'repeating-linear-gradient(0deg,#cfe0fe 0 1px,#fff 1px 8px),repeating-linear-gradient(90deg,#cfe0fe 0 1px,transparent 1px 8px)',
    },
    {
        id: 'dots',
        label: 'Puntos',
        swatch: 'radial-gradient(#0006 1px, #faf5e1 1.5px) 0 0/8px 8px',
    },
    { id: 'black', label: 'Pizarrón', swatch: '#1b1d1b' },
];

const width = ref(canvas.value.width);
const height = ref(canvas.value.height);
watch(canvas, (c) => {
    width.value = c.width;
    height.value = c.height;
});

const valid = computed(
    () =>
        width.value >= 1500 &&
        width.value <= MURAL_BOUNDS.width &&
        height.value >= 1000 &&
        height.value <= MURAL_BOUNDS.height,
);

function apply(patch: Partial<Canvas>): void {
    const next = { ...canvas.value, ...patch };
    next.width = Math.round(Math.min(Math.max(next.width, 1500), MURAL_BOUNDS.width));
    next.height = Math.round(Math.min(Math.max(next.height, 1000), MURAL_BOUNDS.height));
    emit('apply', next);
}
</script>

<template>
    <section
        class="hud-panel pointer-events-auto absolute right-3 bottom-16 z-10 flex w-80 flex-col gap-3 p-3"
        aria-label="Lienzo"
        data-testid="canvas-settings"
    >
        <header class="flex items-center justify-between">
            <h2 class="text-sm font-semibold">Lienzo</h2>
            <button
                type="button"
                class="hx-icon !size-7"
                aria-label="Cerrar"
                @click="emit('close')"
            >
                <X class="size-4" />
            </button>
        </header>

        <div class="flex flex-col gap-1.5">
            <p class="term-label">Tamaño</p>
            <div class="flex flex-wrap gap-1">
                <button
                    v-for="p in PRESETS"
                    :key="p.label"
                    type="button"
                    class="rounded-full border-2 border-border px-2.5 py-0.5 text-xs font-semibold"
                    :class="
                        canvas.width === p.width && canvas.height === p.height
                            ? 'bg-foreground text-background'
                            : 'hover:bg-hx-lime hover:text-black'
                    "
                    @click="apply({ width: p.width, height: p.height })"
                >
                    {{ p.label }}
                </button>
            </div>
            <form
                class="flex items-center gap-1.5 text-xs"
                @submit.prevent="apply({ width, height })"
            >
                <input
                    v-model.number="width"
                    type="number"
                    min="1500"
                    :max="MURAL_BOUNDS.width"
                    step="100"
                    class="w-20 rounded-md border-2 border-border bg-card px-1.5 py-1"
                    aria-label="Ancho"
                />
                ×
                <input
                    v-model.number="height"
                    type="number"
                    min="1000"
                    :max="MURAL_BOUNDS.height"
                    step="100"
                    class="w-20 rounded-md border-2 border-border bg-card px-1.5 py-1"
                    aria-label="Alto"
                />
                <button type="submit" class="hx-btn !px-3 !py-1" :disabled="!valid">Aplicar</button>
            </form>
            <p class="text-[0.7rem] text-muted-foreground">
                Máximo {{ MURAL_BOUNDS.width }} × {{ MURAL_BOUNDS.height }}. El cambio lo ve toda la
                sala.
            </p>
        </div>

        <div class="flex flex-col gap-1.5">
            <p class="term-label">Papel</p>
            <div class="grid grid-cols-3 gap-1.5">
                <button
                    v-for="p in PAPERS"
                    :key="p.id"
                    type="button"
                    class="flex flex-col items-center gap-1 rounded-lg border-2 p-1.5 text-xs font-semibold"
                    :class="
                        canvas.paper === p.id
                            ? 'border-foreground bg-hx-lime text-black'
                            : 'border-transparent hover:border-border'
                    "
                    :aria-pressed="canvas.paper === p.id"
                    @click="apply({ paper: p.id })"
                >
                    <span
                        class="h-8 w-full rounded border-2 border-black"
                        :style="{ background: p.swatch }"
                    />
                    {{ p.label }}
                </button>
            </div>
        </div>
    </section>
</template>
