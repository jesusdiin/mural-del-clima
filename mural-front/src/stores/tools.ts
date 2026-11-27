import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { Tool } from '@mural/shared';
import type { EngineTool } from '@/mural/types';

/** Ink palette: HxNF accents first, then colours that read well on kraft paper. */
export const INK_COLORS = [
    '#000000',
    '#ffffff',
    '#0be340',
    '#e0fa49',
    '#ff8636',
    '#2e7dfc',
    '#fd8cbb',
    '#fc3169',
    '#1d3557',
    '#c1121f',
    '#2a9d8f',
    '#e9a23b',
    '#6a4c93',
    '#8d5524',
    '#00b4d8',
    '#7a7a7a',
];

/** Post-it colours (HxNF accents). */
export const NOTE_COLORS = ['#e0fa49', '#fd8cbb', '#ff8636', '#0be340', '#2e7dfc', '#ffffff'];

/** Stroke thickness multipliers offered in the toolbar. */
export const STROKE_SIZES = [
    { label: 'Fino', value: 0.5 },
    { label: 'Normal', value: 1 },
    { label: 'Grueso', value: 2 },
    { label: 'Extra', value: 3.5 },
] as const;

/** Pointer tool, ink colour and size. Pure UI state; nothing here is shared with the room. */
export const useToolsStore = defineStore('tools', () => {
    const tool = ref<EngineTool>('hand');
    const color = ref<string>('#000000');
    const size = ref(1);
    /** Freehand style used to trace shapes (line, arrow, rectangle, ellipse). */
    const shapeStyle = ref<Tool>('marker');
    /** Holding Space temporarily switches to the hand to pan while drawing. */
    const spaceHeld = ref(false);

    /** Sticker the sticker tool stamps, and its size (scale). */
    const stickerKind = ref<string | null>(null);
    const stickerScale = ref(1);
    /** Post-it colour for the note tool. */
    const noteColor = ref('#e0fa49');

    const effectiveTool = computed<EngineTool>(() => (spaceHeld.value ? 'hand' : tool.value));

    return {
        tool,
        color,
        size,
        shapeStyle,
        spaceHeld,
        effectiveTool,
        stickerKind,
        stickerScale,
        noteColor,
    };
});
