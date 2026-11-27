<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import type { RoomCode } from '@mural/shared';
import { Button } from '@/components/ui/button';
import { useMuralEngine } from '@/composables/useMuralEngine';
import { useRoom } from '@/multiplayer/useRoom';
import { useRoomUiStore } from '@/stores/room-ui';
import BatchPanel from './BatchPanel.vue';
import CardActions from './CardActions.vue';
import CardViewer from './CardViewer.vue';
import FacilitatorGuide from '@/features/facilitation/FacilitatorGuide.vue';
import RoomHud from './RoomHud.vue';
import StickerActions from './StickerActions.vue';
import ToolBar from './ToolBar.vue';
import ViewControls from './ViewControls.vue';
import NoteEditor from './NoteEditor.vue';
import CanvasSettings from './CanvasSettings.vue';
import { useToolShortcuts } from './useToolShortcuts';

const props = defineProps<{ code: RoomCode }>();

const host = ref<HTMLElement | null>(null);
const { engine, error: engineError } = useMuralEngine(host);
const room = useRoom(props.code, engine);
const ui = useRoomUiStore();

/** Local orientation of the table, in degrees (0, 90, 180, 270). */
const orientation = ref(0);
const exporting = ref(false);
const exportFailed = ref(false);
const canvasOpen = ref(false);

function rotateView(delta: number): void {
    const scene = engine.value;
    if (!scene) return;
    scene.rotateView(delta);
    const deg = Math.round((scene.viewRotation * 180) / Math.PI) % 360;
    orientation.value = deg < 0 ? deg + 360 : deg;
}

function rotateSelection(delta: number): void {
    if (ui.selectedCardId) return room.rotateCard(ui.selectedCardId, delta);
    if (ui.selectedStickerId && ui.stickerInfo) {
        const { scale, rotation } = ui.stickerInfo;
        room.transformSticker(
            ui.selectedStickerId,
            scale,
            Math.round((rotation + delta) * 100) / 100,
        );
    }
}

async function download(): Promise<void> {
    const scene = engine.value;
    if (!scene || exporting.value) return;
    exporting.value = true;
    exportFailed.value = false;
    try {
        const blob = await scene.exportPng();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
        a.href = url;
        a.download = `mural-clima-${props.code}-${stamp}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
        exportFailed.value = true;
    } finally {
        exporting.value = false;
    }
}

useToolShortcuts({
    undo: () => room.undo(),
    rotateSelection,
    rotateView,
    flipSelection: () => {
        if (ui.selectedCardId) room.flipCard(ui.selectedCardId);
    },
    deleteSelection: () => {
        if (ui.selectedStickerId) room.removeSticker(ui.selectedStickerId);
    },
    zoom: (f) => engine.value?.zoomBy(f),
    fit: () => engine.value?.fitView(),
    deselect: () => room.deselect(),
});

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
    <main class="relative h-full w-full overflow-hidden bg-background">
        <div ref="host" class="absolute inset-0 touch-none" data-testid="mural-canvas" />
        <RoomHud />
        <BatchPanel @release="room.releaseNextBatch" />
        <ToolBar @undo="room.undo" />
        <CardActions
            @flip="room.flipCard"
            @scale="room.scaleCard"
            @rotate="room.rotateCard"
            @close="room.deselect"
        />
        <StickerActions
            :is-note="!!ui.selectedStickerId && room.isNote(ui.selectedStickerId)"
            @edit="room.editNote"
            @transform="room.transformSticker"
            @raise="room.raiseSticker"
            @remove="room.removeSticker"
            @close="room.deselect"
        />
        <ViewControls
            :orientation="orientation"
            :busy="exporting"
            @zoom="(f) => engine?.zoomBy(f)"
            @fit="engine?.fitView()"
            @rotate="rotateView"
            @download="download"
            @canvas="canvasOpen = !canvasOpen"
        />
        <CanvasSettings v-if="canvasOpen" @apply="room.setCanvas" @close="canvasOpen = false" />
        <NoteEditor @preview="room.previewNote" @save="room.saveNote" />
        <p
            v-if="exportFailed"
            class="hud-panel absolute right-3 bottom-16 px-3 py-1.5 text-xs text-hx-red"
            role="alert"
        >
            No se pudo generar la imagen. Inténtalo de nuevo.
        </p>
        <FacilitatorGuide @release="room.releaseNextBatch" />
        <CardViewer />
        <div v-if="blocking" class="absolute inset-0 grid place-items-center bg-background/85 p-6">
            <div
                class="hud-panel flex max-w-sm flex-col items-center gap-3 p-6 text-center"
                role="alert"
            >
                <p class="term-label">error</p>
                <h2 class="text-lg font-bold">{{ blocking.title }}</h2>
                <p class="text-sm text-muted-foreground">{{ blocking.body }}</p>
                <Button as-child><RouterLink to="/">Volver al inicio</RouterLink></Button>
            </div>
        </div>
    </main>
</template>
