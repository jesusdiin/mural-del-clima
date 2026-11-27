<script setup lang="ts">
import { computed } from 'vue';
import { Layers } from '@lucide/vue';
import { storeToRefs } from 'pinia';
import { CLIMATE_FRESK_BATCH_LABELS } from '@mural/shared';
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
    const label =
        CLIMATE_FRESK_BATCH_LABELS[releasedBatches.value - 1] ?? `Lote ${releasedBatches.value}`;
    return `${label} · paso ${releasedBatches.value} de ${batchCount.value}`;
});

const nextLabel = computed(
    () => CLIMATE_FRESK_BATCH_LABELS[releasedBatches.value] ?? `lote ${releasedBatches.value + 1}`,
);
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
                :class="n <= releasedBatches ? 'bg-hx-green' : 'bg-secondary'"
                :aria-label="`Lote ${n}${n <= releasedBatches ? ' (repartido)' : ''}`"
            />
        </ol>
        <span class="text-xs whitespace-nowrap text-foreground" data-testid="batch-caption">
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
            <Layers /> Soltar {{ nextLabel }}
        </Button>
        <span v-else class="w-1" />
    </div>
</template>
