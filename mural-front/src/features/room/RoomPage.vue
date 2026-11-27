<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import type { RoomCode } from '@mural/shared';
import { Button } from '@/components/ui/button';
import { useMuralEngine } from '@/composables/useMuralEngine';
import { useRoom } from '@/multiplayer/useRoom';
import { useRoomUiStore } from '@/stores/room-ui';
import BatchPanel from './BatchPanel.vue';
import RoomHud from './RoomHud.vue';
import ToolBar from './ToolBar.vue';
import { useToolShortcuts } from './useToolShortcuts';

const props = defineProps<{ code: RoomCode }>();

const host = ref<HTMLElement | null>(null);
const { engine, error: engineError } = useMuralEngine(host);
const { releaseNextBatch } = useRoom(props.code, engine);
useToolShortcuts();

const ui = useRoomUiStore();
const blocking = computed(() => {
    if (engineError.value)
        return {
            title: 'No se pudo iniciar el mural',
            body: 'Tu navegador no soporta WebGL o falló la inicialización.',
        };
    if (ui.status === 'not_found')
        return {
            title: 'Sala no encontrada',
            body: `No existe ninguna sala con el código ${props.code}.`,
        };
    if (ui.status === 'full')
        return {
            title: 'Sala completa',
            body: 'Esta sala alcanzó el número máximo de participantes.',
        };
    return null;
});
</script>

<template>
    <main class="relative h-full w-full overflow-hidden">
        <div ref="host" class="absolute inset-0 touch-none" data-testid="mural-canvas" />
        <RoomHud />
        <BatchPanel @release="releaseNextBatch" />
        <ToolBar />
        <div v-if="blocking" class="absolute inset-0 grid place-items-center bg-background/80 p-6">
            <div
                class="flex max-w-sm flex-col items-center gap-3 rounded-xl border bg-card p-6 text-center"
                role="alert"
            >
                <h2 class="text-lg font-bold">{{ blocking.title }}</h2>
                <p class="text-sm text-muted-foreground">{{ blocking.body }}</p>
                <Button as-child><RouterLink to="/">Volver al inicio</RouterLink></Button>
            </div>
        </div>
    </main>
</template>
