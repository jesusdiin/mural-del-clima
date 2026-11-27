<script setup lang="ts">
import {
    Download,
    Frame,
    LoaderCircle,
    Maximize,
    RotateCcw,
    RotateCw,
    ZoomIn,
    ZoomOut,
} from '@lucide/vue';

defineProps<{ orientation: number; busy: boolean }>();
const emit = defineEmits<{
    zoom: [factor: number];
    fit: [];
    rotate: [delta: number];
    download: [];
    canvas: [];
}>();
</script>

<template>
    <div
        class="hud-panel pointer-events-auto absolute right-3 bottom-3 flex items-center gap-0.5 p-1"
        role="toolbar"
        aria-label="Vista del mural"
    >
        <button
            type="button"
            class="hx-icon"
            aria-label="Alejar"
            title="Alejar (-)"
            @click="emit('zoom', 1 / 1.25)"
        >
            <ZoomOut class="size-4" />
        </button>
        <button
            type="button"
            class="hx-icon"
            aria-label="Acercar"
            title="Acercar (+)"
            @click="emit('zoom', 1.25)"
        >
            <ZoomIn class="size-4" />
        </button>
        <button
            type="button"
            class="hx-icon"
            aria-label="Ver todo el mural"
            title="Ver todo el mural (0)"
            @click="emit('fit')"
        >
            <Maximize class="size-4" />
        </button>
        <span class="mx-1 h-6 w-px bg-border" />
        <button
            type="button"
            class="hx-icon"
            aria-label="Girar la mesa a la izquierda"
            title="Girar la mesa (solo tu vista) · Shift+Q"
            data-testid="view-rotate-left"
            @click="emit('rotate', -Math.PI / 2)"
        >
            <RotateCcw class="size-4" />
        </button>
        <span class="w-9 text-center text-[0.65rem] text-foreground tabular-nums"
            >{{ orientation }}°</span
        >
        <button
            type="button"
            class="hx-icon"
            aria-label="Girar la mesa a la derecha"
            title="Girar la mesa (solo tu vista) · Shift+W"
            data-testid="view-rotate-right"
            @click="emit('rotate', Math.PI / 2)"
        >
            <RotateCw class="size-4" />
        </button>
        <span class="mx-1 h-6 w-px bg-border" />
        <button
            type="button"
            class="hx-btn ghost"
            title="Tamaño y tipo de papel del lienzo"
            data-testid="canvas-open"
            @click="emit('canvas')"
        >
            <Frame class="size-4" />
            <span class="hidden sm:inline">Lienzo</span>
        </button>
        <button
            type="button"
            class="hx-btn"
            :disabled="busy"
            data-testid="download-mural"
            title="Descargar el mural como imagen PNG"
            @click="emit('download')"
        >
            <LoaderCircle v-if="busy" class="size-4 animate-spin" />
            <Download v-else class="size-4" />
            <span class="hidden sm:inline">Descargar</span>
        </button>
    </div>
</template>
