<script setup lang="ts">
import { computed } from 'vue';
import type { ConnectionStatus } from '@/multiplayer/RoomClient';

const props = defineProps<{ status: ConnectionStatus }>();

const view = computed(() => {
    switch (props.status) {
        case 'open':
            return { label: 'En línea', dot: 'bg-emerald-500' };
        case 'connecting':
            return { label: 'Conectando…', dot: 'bg-amber-500 animate-pulse' };
        case 'reconnecting':
            return { label: 'Reconectando…', dot: 'bg-amber-500 animate-pulse' };
        default:
            return { label: 'Desconectado', dot: 'bg-stone-400' };
    }
});
</script>

<template>
    <span
        class="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground"
        data-testid="connection-status"
        :data-status="status"
    >
        <span class="size-2 rounded-full" :class="view.dot" />
        {{ view.label }}
    </span>
</template>
