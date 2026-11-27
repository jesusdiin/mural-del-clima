<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { RefreshCcw, RotateCw, X } from '@lucide/vue';
import { ACTIVE_TEMPLATE } from '@mural/shared';
import { cardImage } from '@/multiplayer/useRoom';
import { useRoomUiStore } from '@/stores/room-ui';

/**
 * Large, personal view of a card. Turning it over or rotating it here is local to this
 * screen, so any number of participants can read the same card at the same time.
 */
const ui = useRoomUiStore();
const { viewerCardId, selectedInfo, selectedCardId } = storeToRefs(ui);

const showBack = ref(false);
const quarterTurns = ref(0);

const card = computed(() => ACTIVE_TEMPLATE.cards.find((c) => c.id === viewerCardId.value));

watch(viewerCardId, () => {
    // Open on the side the card shows on the mural.
    showBack.value =
        selectedCardId.value === viewerCardId.value
            ? (selectedInfo.value?.flipped ?? false)
            : false;
    quarterTurns.value = 0;
});

function close(): void {
    ui.viewerCardId = null;
}

function onKey(e: KeyboardEvent): void {
    if (!viewerCardId.value) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'f' || e.key === 'F' || e.key === ' ') {
        e.preventDefault();
        e.stopImmediatePropagation(); // keep Space from switching to the pan tool
        showBack.value = !showBack.value;
    } else if (e.key === 'r' || e.key === 'R') quarterTurns.value++;
}

onMounted(() => window.addEventListener('keydown', onKey, true));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true));
</script>

<template>
    <div
        v-if="card"
        class="absolute inset-0 z-30 grid place-items-center bg-black/85 p-4 backdrop-blur-sm"
        data-testid="card-viewer"
        role="dialog"
        aria-modal="true"
        :aria-label="`Carta ${card.number}: ${card.title}`"
        @click.self="close"
    >
        <div class="flex w-full max-w-5xl flex-col items-center gap-4" @click.self="close">
            <div
                class="viewer-stage w-full"
                :style="{ transform: `rotate(${quarterTurns * 90}deg)` }"
                @click="showBack = !showBack"
            >
                <div class="viewer-card" :class="{ 'is-back': showBack }">
                    <img
                        class="face"
                        :src="cardImage(card.id, 'front', false)"
                        :alt="`${card.number}. ${card.title} (imagen)`"
                        draggable="false"
                    />
                    <img
                        class="face back"
                        :src="cardImage(card.id, 'back', false)"
                        :alt="`${card.number}. ${card.title} (texto)`"
                        draggable="false"
                    />
                </div>
            </div>
            <div class="hud-panel flex items-center gap-1 p-1.5">
                <button
                    type="button"
                    class="hx-btn"
                    data-testid="viewer-flip"
                    @click="showBack = !showBack"
                >
                    <RefreshCcw class="size-4" />
                    {{ showBack ? 'Ver imagen' : 'Ver texto' }}
                </button>
                <button
                    type="button"
                    class="hx-btn ghost"
                    data-testid="viewer-rotate"
                    @click="quarterTurns++"
                >
                    <RotateCw class="size-4" /> Girar
                </button>
                <button
                    type="button"
                    class="hx-btn ghost"
                    data-testid="viewer-close"
                    @click="close"
                >
                    <X class="size-4" /> Cerrar
                </button>
            </div>
            <p class="text-xs text-white/60">
                Solo en tu pantalla · F o clic para voltear · R para girar · Esc para cerrar
            </p>
        </div>
    </div>
</template>

<style scoped>
.viewer-stage {
    perspective: 2000px;
    transition: transform 0.35s ease;
    max-height: 72vh;
    aspect-ratio: 527 / 360;
    width: min(100%, calc(72vh * 527 / 360));
    cursor: pointer;
}
.viewer-card {
    position: relative;
    width: 100%;
    height: 100%;
    transform-style: preserve-3d;
    transition: transform 0.55s cubic-bezier(0.2, 0.7, 0.2, 1);
}
.viewer-card.is-back {
    transform: rotateY(180deg);
}
.face {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    border-radius: 18px;
    background: #fff;
    box-shadow:
        0 0 0 1px rgb(11 227 64 / 0.4),
        0 30px 80px -20px rgb(11 227 64 / 0.35);
    backface-visibility: hidden;
    user-select: none;
}
.face.back {
    transform: rotateY(180deg);
}
</style>
