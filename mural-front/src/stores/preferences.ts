import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { z } from 'zod';
import { colorSchema, participantNameSchema } from '@mural/shared';

const STORAGE_KEY = 'mural:preferences';

export const PLAYER_COLORS = [
    '#e4572e',
    '#2a9d8f',
    '#3d5a80',
    '#9c6ade',
    '#e9a23b',
    '#d1495b',
    '#4c956c',
    '#1d3557',
];

const storedSchema = z.object({ name: participantNameSchema, color: colorSchema });

function load(): z.infer<typeof storedSchema> {
    try {
        const parsed = storedSchema.safeParse(
            JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'),
        );
        if (parsed.success) return parsed.data;
    } catch {
        // ignore corrupted storage
    }
    const n = Math.floor(Math.random() * 900 + 100);
    const color = PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)] ?? '#e4572e';
    return { name: `Guest ${n}`, color };
}

/** Local, non-authoritative user preferences. */
export const usePreferencesStore = defineStore('preferences', () => {
    const initial = load();
    const name = ref(initial.name);
    const color = ref(initial.color);

    watch([name, color], () => {
        const parsed = storedSchema.safeParse({ name: name.value, color: color.value });
        if (parsed.success) localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed.data));
    });

    return { name, color };
});
