import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { EngineTool } from '@/mural/types';

/** Marker colours, chosen to read well on kraft paper. */
export const INK_COLORS = ['#1d3557', '#c1121f', '#2a9d8f', '#e9a23b', '#6a4c93', '#ffffff'];

/** Pointer tool and ink colour. Pure UI state; nothing here is shared with the room. */
export const useToolsStore = defineStore('tools', () => {
    const tool = ref<EngineTool>('hand');
    const color = ref<string>(INK_COLORS[0] ?? '#1d3557');
    /** Holding Space temporarily switches to the hand to pan while drawing. */
    const spaceHeld = ref(false);

    const effectiveTool = computed<EngineTool>(() => (spaceHeld.value ? 'hand' : tool.value));

    return { tool, color, spaceHeld, effectiveTool };
});
