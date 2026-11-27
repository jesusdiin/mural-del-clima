<script setup lang="ts">
import { Eraser, Hand, Highlighter, Pencil } from '@lucide/vue';
import { storeToRefs } from 'pinia';
import type { EngineTool } from '@/mural/types';
import { INK_COLORS, useToolsStore } from '@/stores/tools';

const tools = useToolsStore();
const { tool, color } = storeToRefs(tools);

const options: Array<{ value: EngineTool; label: string; key: string; icon: typeof Hand }> = [
    { value: 'hand', label: 'Mover', key: 'V', icon: Hand },
    { value: 'crayon', label: 'Crayola', key: 'C', icon: Pencil },
    { value: 'marker', label: 'Plumón', key: 'M', icon: Highlighter },
    { value: 'eraser', label: 'Borrador', key: 'E', icon: Eraser },
];

function pickColor(c: string): void {
    color.value = c;
    if (tool.value === 'hand' || tool.value === 'eraser') tool.value = 'marker';
}
</script>

<template>
    <nav
        class="hud-panel pointer-events-auto absolute top-1/2 left-3 flex -translate-y-1/2 flex-col items-center gap-1 p-1.5"
        aria-label="Herramientas"
    >
        <button
            v-for="o in options"
            :key="o.value"
            type="button"
            class="grid size-10 place-items-center rounded-md text-foreground transition-colors outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/50"
            :class="tool === o.value ? 'bg-primary text-primary-foreground hover:bg-primary' : ''"
            :aria-pressed="tool === o.value"
            :aria-label="`${o.label} (${o.key})`"
            :title="`${o.label} (${o.key})`"
            :data-testid="`tool-${o.value}`"
            @click="tool = o.value"
        >
            <component :is="o.icon" class="size-5" />
        </button>

        <div class="my-1 h-px w-7 bg-border" />

        <button
            v-for="c in INK_COLORS"
            :key="c"
            type="button"
            class="size-6 rounded-full border border-black/15 transition-transform outline-none hover:scale-110 focus-visible:ring-[3px] focus-visible:ring-ring/50"
            :class="color === c ? 'ring-2 ring-foreground ring-offset-2 ring-offset-card' : ''"
            :style="{ backgroundColor: c }"
            :aria-pressed="color === c"
            :aria-label="`Color ${c}`"
            @click="pickColor(c)"
        />
    </nav>
</template>

<style scoped>
.hud-panel {
    border-radius: var(--radius-lg);
    border: 1px solid var(--border);
    background: var(--card);
    box-shadow: 0 2px 0 0 var(--border);
}
</style>
