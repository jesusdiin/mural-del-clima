<script setup lang="ts">
import { computed } from 'vue';
import { Layers } from '@lucide/vue';
import { storeToRefs } from 'pinia';
import { Button } from '@/components/ui/button';
import { useRoomUiStore } from '@/stores/room-ui';

defineEmits<{ release: [] }>();

const ui = useRoomUiStore();
const { releasedBatches, batchCount, isFacilitator, allReleased, facilitator, status } =
    storeToRefs(ui);

const caption = computed(() => {
    if (allReleased.value) return 'Todos los lotes repartidos';
    if (releasedBatches.value === 0) {
        if (isFacilitator.value) return 'El mural está vacío: suelta el primer lote';
        return facilitator.value
            ? `Esperando a que ${facilitator.value.name} suelte el primer lote…`
            : 'Esperando al facilitador…';
    }
    return `Lote ${releasedBatches.value} de ${batchCount.value}`;
});
</script>

<template>
    <div
        v-if="batchCount > 0"
        class="hud-panel pointer-events-auto absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-4 py-1.5 pr-1.5 pl-4"
        data-testid="batch-panel"
        :data-released="releasedBatches"
    >
        <ol class="flex items-center gap-1.5" aria-label="Progreso de lotes">
            <li
                v-for="n in batchCount"
                :key="n"
                class="h-2 w-5 rounded-full transition-colors"
                :class="n <= releasedBatches ? 'bg-accent' : 'bg-muted-foreground/25'"
                :aria-label="`Lote ${n}${n <= releasedBatches ? ' (repartido)' : ''}`"
            />
        </ol>
        <span class="text-sm font-semibold whitespace-nowrap" data-testid="batch-caption">
            {{ caption }}
        </span>
        <Button
            v-if="isFacilitator && !allReleased"
            size="sm"
            variant="accent"
            :disabled="status !== 'open'"
            data-testid="release-batch"
            @click="$emit('release')"
        >
            <Layers /> Soltar lote {{ releasedBatches + 1 }}
        </Button>
        <span v-else class="w-1" />
    </div>
</template>

<style scoped>
.hud-panel {
    border-radius: var(--radius-lg);
    border: 1px solid var(--border);
    background: var(--card);
    box-shadow: 0 2px 0 0 var(--border);
}
</style>
