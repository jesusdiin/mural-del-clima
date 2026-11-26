<script setup lang="ts">
import { computed } from 'vue';
import type { Participant } from '@mural/shared';

const props = defineProps<{ participants: Participant[]; selfId: string | null }>();

const MAX_VISIBLE = 6;
const visible = computed(() => props.participants.slice(0, MAX_VISIBLE));
const overflow = computed(() => Math.max(0, props.participants.length - MAX_VISIBLE));

function initials(name: string): string {
    return name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('');
}
</script>

<template>
    <div class="flex items-center gap-2">
        <ul class="flex -space-x-2">
            <li
                v-for="p in visible"
                :key="p.id"
                class="grid size-9 place-items-center rounded-full border-2 border-card text-xs font-bold text-white"
                :style="{ backgroundColor: p.color }"
                :title="p.id === selfId ? `${p.name} (tú)` : p.name"
            >
                {{ initials(p.name) }}
            </li>
        </ul>
        <span v-if="overflow" class="text-xs font-semibold text-muted-foreground"
            >+{{ overflow }}</span
        >
        <span class="text-sm font-semibold tabular-nums" data-testid="participant-count">
            {{ participants.length }}
        </span>
    </div>
</template>
