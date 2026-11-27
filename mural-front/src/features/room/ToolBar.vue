<script setup lang="ts">
import { computed, ref } from 'vue';
import {
    Brush,
    Circle,
    Eraser,
    Hand,
    Highlighter,
    Minus,
    MoveUpRight,
    PenLine,
    Pencil,
    Square,
    Sticker,
    StickyNote,
    Type,
    Undo2,
    X,
} from '@lucide/vue';
import { storeToRefs } from 'pinia';
import type { Tool } from '@mural/shared';
import type { EngineTool } from '@/mural/types';
import { INK_COLORS, NOTE_COLORS, STROKE_SIZES, useToolsStore } from '@/stores/tools';
import { STICKER_CATEGORIES, STICKER_SIZES } from '@/features/stickers/catalog';

defineEmits<{ undo: [] }>();

const tools = useToolsStore();
const { tool, color, size, shapeStyle, stickerKind, stickerScale, noteColor } = storeToRefs(tools);

interface Option {
    value: EngineTool;
    label: string;
    key: string;
    icon: typeof Hand;
}

const DRAW: Option[] = [
    { value: 'pen', label: 'Pluma', key: 'P', icon: PenLine },
    { value: 'marker', label: 'Plumón', key: 'M', icon: Highlighter },
    { value: 'crayon', label: 'Crayola', key: 'C', icon: Pencil },
    { value: 'brush', label: 'Pincel', key: 'B', icon: Brush },
    { value: 'highlighter', label: 'Resaltador', key: 'U', icon: Highlighter },
];
const SHAPES: Option[] = [
    { value: 'line', label: 'Línea', key: 'L', icon: Minus },
    { value: 'arrow', label: 'Flecha', key: 'A', icon: MoveUpRight },
    { value: 'rect', label: 'Rectángulo', key: 'R', icon: Square },
    { value: 'ellipse', label: 'Elipse', key: 'O', icon: Circle },
];
const DRAW_TOOLS = new Set<EngineTool>(DRAW.map((o) => o.value));
const SHAPE_TOOLS = new Set<EngineTool>(SHAPES.map((o) => o.value));

const usesInk = computed(() => DRAW_TOOLS.has(tool.value) || SHAPE_TOOLS.has(tool.value));
const isCustomColor = computed(() => !INK_COLORS.includes(color.value));

function pick(value: EngineTool): void {
    tool.value = value;
    if (DRAW_TOOLS.has(value)) shapeStyle.value = value as Tool;
    pickerOpen.value = false;
}

function pickColor(c: string): void {
    color.value = c;
    if (!usesInk.value) tool.value = shapeStyle.value;
}

const pickerOpen = ref(false);
const category = ref(STICKER_CATEGORIES[0]?.id ?? '');
const current = computed(
    () => STICKER_CATEGORIES.find((c) => c.id === category.value) ?? STICKER_CATEGORIES[0],
);
const selectedSrc = computed(
    () =>
        STICKER_CATEGORIES.flatMap((c) => c.stickers).find((s) => s.id === stickerKind.value)?.src,
);

function pickSticker(id: string): void {
    stickerKind.value = id;
    tool.value = 'sticker';
    pickerOpen.value = false; // free the table: the next click stamps it
}

function toggleStickers(): void {
    pickerOpen.value = !pickerOpen.value;
    if (pickerOpen.value && stickerKind.value) tool.value = 'sticker';
}
</script>

<template>
    <nav
        class="hud-panel pointer-events-auto absolute top-1/2 left-3 flex max-h-[calc(100vh-7rem)] w-[5.6rem] -translate-y-1/2 flex-col gap-2 overflow-y-auto p-2"
        aria-label="Herramientas"
    >
        <div class="grid grid-cols-2 gap-1">
            <button
                type="button"
                class="hx-icon"
                :class="{ 'is-on': tool === 'hand' }"
                :aria-pressed="tool === 'hand'"
                aria-label="Mover (V)"
                title="Mover cartas y stickers, desplazarte (V)"
                data-testid="tool-hand"
                @click="pick('hand')"
            >
                <Hand class="size-5" />
            </button>
            <button
                type="button"
                class="hx-icon"
                aria-label="Deshacer (Ctrl+Z)"
                title="Deshacer tu último trazo o sticker (Ctrl+Z)"
                data-testid="tool-undo"
                @click="$emit('undo')"
            >
                <Undo2 class="size-5" />
            </button>
        </div>

        <p class="term-label !text-[0.6rem]">Dibujo</p>
        <div class="grid grid-cols-2 gap-1">
            <button
                v-for="o in DRAW"
                :key="o.value"
                type="button"
                class="hx-icon"
                :class="{ 'is-on': tool === o.value }"
                :aria-pressed="tool === o.value"
                :aria-label="`${o.label} (${o.key})`"
                :title="`${o.label} (${o.key})`"
                :data-testid="`tool-${o.value}`"
                @click="pick(o.value)"
            >
                <component
                    :is="o.icon"
                    class="size-5"
                    :class="o.value === 'highlighter' ? 'opacity-60' : ''"
                />
            </button>
            <button
                type="button"
                class="hx-icon"
                :class="{ 'is-on': tool === 'eraser' }"
                :aria-pressed="tool === 'eraser'"
                aria-label="Borrador (E)"
                title="Borrador (E)"
                data-testid="tool-eraser"
                @click="pick('eraser')"
            >
                <Eraser class="size-5" />
            </button>
        </div>

        <p class="term-label !text-[0.6rem]">Formas</p>
        <div class="grid grid-cols-2 gap-1">
            <button
                v-for="o in SHAPES"
                :key="o.value"
                type="button"
                class="hx-icon"
                :class="{ 'is-on': tool === o.value }"
                :aria-pressed="tool === o.value"
                :aria-label="`${o.label} (${o.key})`"
                :title="`${o.label} (${o.key}) · se traza con ${shapeStyle}`"
                :data-testid="`tool-${o.value}`"
                @click="pick(o.value)"
            >
                <component :is="o.icon" class="size-5" />
            </button>
        </div>

        <p class="term-label !text-[0.6rem]">Notas</p>
        <div class="grid grid-cols-2 gap-1">
            <button
                type="button"
                class="hx-icon"
                :class="{ 'is-on': tool === 'note' }"
                :aria-pressed="tool === 'note'"
                aria-label="Post-it (N)"
                title="Post-it (N) · clic en la mesa"
                data-testid="tool-note"
                @click="pick('note')"
            >
                <StickyNote class="size-5" />
            </button>
            <button
                type="button"
                class="hx-icon"
                :class="{ 'is-on': tool === 'text' }"
                :aria-pressed="tool === 'text'"
                aria-label="Texto (T)"
                title="Campo de texto (T) · usa el color de tinta"
                data-testid="tool-text"
                @click="pick('text')"
            >
                <Type class="size-5" />
            </button>
        </div>
        <div v-if="tool === 'note'" class="grid grid-cols-3 gap-1" aria-label="Color del post-it">
            <button
                v-for="c in NOTE_COLORS"
                :key="c"
                type="button"
                class="aspect-square rounded-sm border-2 border-black"
                :class="
                    noteColor === c ? 'ring-2 ring-foreground ring-offset-2 ring-offset-card' : ''
                "
                :style="{ backgroundColor: c }"
                :aria-label="`Post-it ${c}`"
                :aria-pressed="noteColor === c"
                @click="noteColor = c"
            />
        </div>

        <button
            type="button"
            class="hx-icon !w-full"
            :class="{ 'is-on': tool === 'sticker' }"
            :aria-pressed="tool === 'sticker'"
            aria-label="Stickers (S)"
            title="Stickers (S)"
            data-testid="tool-sticker"
            @click="toggleStickers"
        >
            <img
                v-if="selectedSrc && tool === 'sticker'"
                :src="selectedSrc"
                class="size-7 object-contain"
                alt=""
            />
            <span v-else class="flex items-center gap-1 text-xs font-semibold">
                <Sticker class="size-5" /> Stickers
            </span>
        </button>

        <p class="term-label !text-[0.6rem]">Grosor</p>
        <div class="grid grid-cols-4 gap-0.5" role="radiogroup" aria-label="Grosor">
            <button
                v-for="s in STROKE_SIZES"
                :key="s.value"
                type="button"
                role="radio"
                class="grid h-7 place-items-center rounded hover:bg-black/10"
                :class="size === s.value ? 'bg-secondary ring-2 ring-foreground' : ''"
                :aria-checked="size === s.value"
                :aria-label="s.label"
                :title="s.label"
                @click="size = s.value"
            >
                <span
                    class="rounded-full"
                    :style="{
                        width: `${3 + s.value * 3}px`,
                        height: `${3 + s.value * 3}px`,
                        background: color,
                        boxShadow: '0 0 0 1.5px var(--foreground)',
                    }"
                />
            </button>
        </div>

        <p class="term-label !text-[0.6rem]">Color</p>
        <div class="grid grid-cols-4 gap-1">
            <button
                v-for="c in INK_COLORS"
                :key="c"
                type="button"
                class="aspect-square rounded-full border border-border transition-transform outline-none hover:scale-110 focus-visible:ring-2 focus-visible:ring-hx-blue"
                :class="color === c ? 'ring-2 ring-foreground ring-offset-2 ring-offset-card' : ''"
                :style="{ backgroundColor: c }"
                :aria-pressed="color === c"
                :aria-label="`Color ${c}`"
                @click="pickColor(c)"
            />
        </div>
        <label
            class="flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-1.5 py-1 text-[0.65rem] hover:bg-hx-lime"
            :class="
                isCustomColor
                    ? 'border-foreground font-semibold text-foreground'
                    : 'text-muted-foreground'
            "
            title="Color personalizado"
        >
            <span
                class="size-4 shrink-0 rounded-full border border-border"
                :style="{ backgroundColor: color }"
            />
            {{ color }}
            <input
                type="color"
                class="sr-only"
                :value="color"
                aria-label="Color personalizado"
                @input="pickColor(($event.target as HTMLInputElement).value)"
            />
        </label>
    </nav>

    <!-- Sticker sheet: categories, sizes and the full HxNF sticker set. -->
    <section
        v-if="pickerOpen"
        class="hud-panel pointer-events-auto absolute top-1/2 left-[7.2rem] z-10 flex max-h-[80vh] w-80 -translate-y-1/2 flex-col gap-2 p-3"
        data-testid="sticker-picker"
        aria-label="Stickers"
    >
        <header class="flex items-center justify-between">
            <h2 class="term-label">Stickers HxNF</h2>
            <button
                type="button"
                class="hx-icon !size-7"
                aria-label="Cerrar stickers"
                @click="pickerOpen = false"
            >
                <X class="size-4" />
            </button>
        </header>
        <div class="flex flex-wrap gap-1">
            <button
                v-for="c in STICKER_CATEGORIES"
                :key="c.id"
                type="button"
                class="rounded-full border px-2 py-0.5 text-xs font-semibold"
                :class="
                    category === c.id
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border hover:bg-hx-lime hover:text-black'
                "
                @click="category = c.id"
            >
                {{ c.name }}
            </button>
        </div>
        <div class="flex items-center gap-1 text-xs">
            <span class="text-muted-foreground">tamaño</span>
            <button
                v-for="s in STICKER_SIZES"
                :key="s.label"
                type="button"
                class="rounded border px-1.5"
                :class="
                    stickerScale === s.scale
                        ? 'border-foreground bg-hx-lime text-black'
                        : 'border-border hover:bg-hx-lime hover:text-black'
                "
                @click="stickerScale = s.scale"
            >
                {{ s.label }}
            </button>
        </div>
        <div class="grid grid-cols-3 gap-2 overflow-y-auto pr-1">
            <button
                v-for="s in current?.stickers ?? []"
                :key="s.id"
                type="button"
                class="grid aspect-square place-items-center rounded-lg border p-1 transition-transform hover:scale-105"
                :class="
                    stickerKind === s.id
                        ? 'border-foreground bg-hx-lime'
                        : 'border-border bg-secondary'
                "
                :aria-pressed="stickerKind === s.id"
                :aria-label="`Sticker ${s.id}`"
                :data-testid="`sticker-${s.id}`"
                @click="pickSticker(s.id)"
            >
                <img :src="s.src" :alt="s.id" class="max-h-full max-w-full" loading="lazy" />
            </button>
        </div>
        <p class="text-xs text-muted-foreground">
            Elige uno y haz clic en la mesa para pegarlo. Arrástralo para moverlo (con esta
            herramienta o con «Mover»); haz clic en él para girarlo, cambiar su tamaño o borrarlo.
            Las cartas siempre quedan encima.
        </p>
    </section>
</template>
