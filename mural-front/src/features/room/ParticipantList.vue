<script setup lang="ts">
import { computed } from 'vue';
import { Crown } from '@lucide/vue';
import type { Participant } from '@mural/shared';

const props = defineProps<{ participants: Participant[]; selfId: string | null }>();

const MAX_VISIBLE = 6;
// Facilitator first, so the person running the session is always visible.
const ordered = computed(() =>
    [...props.participants].sort(
        (a, b) => Number(b.role === 'facilitator') - Number(a.role === 'facilitator'),
    ),
);
const visible = computed(() => ordered.value.slice(0, MAX_VISIBLE));

function tooltip(p: Participant): string {
    const tags = [
        p.id === props.selfId ? 'tú' : null,
        p.role === 'facilitator' ? 'facilitador' : null,
    ];
    const extra = tags.filter(Boolean).join(', ');
    return extra ? `${p.name} (${extra})` : p.name;
}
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
                class="relative grid size-9 place-items-center rounded-full border-2 border-card text-xs font-bold text-white"
                :style="{ backgroundColor: p.color }"
                :title="tooltip(p)"
                :data-role="p.role"
            >
                {{ initials(p.name) }}
                <span
                    v-if="p.role === 'facilitator'"
                    class="absolute -top-2 -right-1 grid size-4 place-items-center rounded-full bg-accent text-accent-foreground ring-2 ring-card"
                    aria-label="Facilitador"
                >
                    <Crown class="size-2.5" />
                </span>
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
