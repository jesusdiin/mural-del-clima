<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { BookOpen, ChevronLeft, ChevronRight, Layers, X, ZoomIn } from '@lucide/vue';
import { CLIMATE_FRESK_BATCH_LABELS } from '@mural/shared';
import { useRoomUiStore } from '@/stores/room-ui';
import { GUIDE_EXTRAS, GUIDE_PHASES, GUIDE_SLIDES, slideSrc } from './guide';
import ImageZoom from '@/components/ImageZoom.vue';

/**
 * Facilitation material: step-by-step script with the slides of the official guide.
 * Rendered only for the facilitator (the server still authorises every facilitator action).
 */
defineEmits<{ release: [] }>();

const ui = useRoomUiStore();
const { isFacilitator, guideOpen, releasedBatches, batchCount, status } = storeToRefs(ui);

const slide = ref(1);
const extra = ref<string | null>(null);
const total = GUIDE_SLIDES.length;

/** The phase that matches the current dealing progress: where the facilitator should be. */
const suggestedPhase = computed(
    () =>
        GUIDE_PHASES.find((p) => p.batch === releasedBatches.value) ??
        (releasedBatches.value >= batchCount.value && batchCount.value > 0
            ? GUIDE_PHASES.find((p) => p.id === 'creatividad')
            : GUIDE_PHASES[0]),
);
const phase = computed(
    () => GUIDE_PHASES.find((p) => slide.value >= p.from && slide.value <= p.to) ?? GUIDE_PHASES[0],
);
const current = computed(() => GUIDE_SLIDES[slide.value - 1]);
/** Image open in the zoom viewer. */
const zoomSrc = ref<string | null>(null);
const extraItem = computed(() => GUIDE_EXTRAS.find((e) => e.id === extra.value) ?? null);
/** The release button is offered in the phase whose batch is next. */
const canRelease = computed(
    () =>
        phase.value?.batch !== undefined &&
        phase.value.batch === releasedBatches.value &&
        status.value === 'open',
);

function go(n: number): void {
    extra.value = null;
    slide.value = Math.min(Math.max(n, 1), total);
}

watch(guideOpen, (open) => {
    if (open && suggestedPhase.value && slide.value === 1) go(suggestedPhase.value.from);
});

function onKey(e: KeyboardEvent): void {
    if (!guideOpen.value || !isFacilitator.value) return;
    if (e.target instanceof HTMLElement && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
        return;
    }
    if (e.key === 'ArrowRight' || e.key === 'PageDown') go(slide.value + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(slide.value - 1);
}
onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>

<template>
    <template v-if="isFacilitator">
        <button
            v-if="!guideOpen"
            type="button"
            class="hud-panel pointer-events-auto absolute top-20 right-3 flex items-center gap-2 bg-hx-lime px-3 py-2 text-sm font-bold !text-black"
            data-testid="guide-open"
            @click="guideOpen = true"
        >
            <BookOpen class="size-4" /> Guía de facilitación
        </button>

        <aside
            v-else
            class="hud-panel pointer-events-auto absolute top-20 right-3 bottom-3 z-20 flex w-[min(560px,calc(100vw-1.5rem))] flex-col overflow-hidden"
            data-testid="facilitator-guide"
            aria-label="Guía de facilitación"
        >
            <header
                class="flex items-center justify-between border-b-2 border-border bg-hx-lime px-3 py-2 text-black"
            >
                <div class="flex items-center gap-2">
                    <BookOpen class="size-4" />
                    <h2 class="term-label">Guía de facilitación</h2>
                    <span class="rounded bg-hx-lime px-1.5 text-xs font-bold text-black"
                        >solo tú la ves</span
                    >
                </div>
                <button
                    type="button"
                    class="grid size-7 place-items-center rounded hover:bg-black/10"
                    aria-label="Cerrar guía"
                    data-testid="guide-close"
                    @click="guideOpen = false"
                >
                    <X class="size-4" />
                </button>
            </header>

            <!-- Phases of the 3 h workshop. -->
            <nav class="flex gap-1 overflow-x-auto border-b border-border p-2" aria-label="Fases">
                <button
                    v-for="p in GUIDE_PHASES"
                    :key="p.id"
                    type="button"
                    class="shrink-0 rounded-md border px-2 py-1 text-left text-xs leading-tight"
                    :class="[
                        phase?.id === p.id && !extra
                            ? 'border-foreground bg-foreground text-background'
                            : 'border-border hover:bg-hx-lime hover:text-black',
                        p.batch !== undefined && p.batch < releasedBatches ? 'opacity-60' : '',
                    ]"
                    :data-testid="`phase-${p.id}`"
                    @click="go(p.from)"
                >
                    <span class="block font-bold">{{ p.label }}</span>
                    <span class="tabular-nums">{{ p.time }} · {{ p.minutes }}′</span>
                    <span
                        v-if="suggestedPhase?.id === p.id"
                        class="ml-1 rounded bg-hx-orange px-1 font-bold text-black"
                        >ahora</span
                    >
                </button>
            </nav>

            <div class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
                <template v-if="extraItem">
                    <button
                        type="button"
                        class="group relative cursor-zoom-in"
                        :aria-label="`Ampliar ${extraItem.label}`"
                        @click="zoomSrc = extraItem.src"
                    >
                        <img
                            :src="extraItem.src"
                            :alt="extraItem.label"
                            class="w-full rounded-lg border-2 border-border"
                        />
                        <span class="zoom-chip"><ZoomIn class="size-4" /> Ampliar</span>
                    </button>
                    <p class="text-sm font-semibold">{{ extraItem.label }}</p>
                </template>
                <template v-else>
                    <div
                        v-if="phase"
                        class="rounded-lg border-2 border-border bg-hx-lime p-2 text-sm text-black"
                        data-testid="phase-tip"
                    >
                        <strong>{{ phase.label }}:</strong> {{ phase.tip }}
                    </div>
                    <button
                        type="button"
                        class="group relative cursor-zoom-in"
                        aria-label="Ampliar diapositiva"
                        @click="zoomSrc = slideSrc(slide)"
                    >
                        <img
                            :src="slideSrc(slide)"
                            :alt="current?.title ?? `Diapositiva ${slide}`"
                            class="w-full rounded-lg border-2 border-border bg-white"
                            data-testid="guide-slide"
                            :data-slide="slide"
                        />
                        <span class="zoom-chip"><ZoomIn class="size-4" /> Ampliar</span>
                    </button>
                    <div class="flex items-center justify-between gap-2">
                        <button
                            type="button"
                            class="nav"
                            :disabled="slide <= 1"
                            aria-label="Diapositiva anterior"
                            data-testid="guide-prev"
                            @click="go(slide - 1)"
                        >
                            <ChevronLeft class="size-4" />
                        </button>
                        <span class="text-xs font-semibold tabular-nums" data-testid="guide-counter"
                            >{{ slide }} / {{ total }}</span
                        >
                        <button
                            type="button"
                            class="nav"
                            :disabled="slide >= total"
                            aria-label="Diapositiva siguiente"
                            data-testid="guide-next"
                            @click="go(slide + 1)"
                        >
                            <ChevronRight class="size-4" />
                        </button>
                    </div>
                    <button
                        v-if="canRelease && phase?.batch !== undefined"
                        type="button"
                        class="flex items-center justify-center gap-2 rounded-lg border-2 border-black bg-hx-orange px-3 py-2 font-bold text-black shadow-[var(--panel-shadow)]"
                        data-testid="guide-release"
                        @click="$emit('release')"
                    >
                        <Layers class="size-4" /> Soltar
                        {{ CLIMATE_FRESK_BATCH_LABELS[phase.batch] ?? `lote ${phase.batch + 1}` }}
                    </button>
                    <details
                        open
                        class="rounded-lg border-2 border-border p-2 text-sm leading-relaxed text-foreground"
                    >
                        <summary class="cursor-pointer font-semibold">
                            Texto de la diapositiva
                        </summary>
                        <p class="mt-1 whitespace-pre-line text-foreground">{{ current?.text }}</p>
                    </details>
                </template>

                <div class="mt-auto border-t border-border pt-2">
                    <p class="term-label mb-1">Material de referencia</p>
                    <div class="flex flex-wrap gap-1">
                        <button
                            v-for="e in GUIDE_EXTRAS"
                            :key="e.id"
                            type="button"
                            class="rounded-full border px-2 py-0.5 text-xs font-semibold"
                            :class="
                                extra === e.id
                                    ? 'border-foreground bg-foreground text-background'
                                    : 'border-border hover:bg-hx-lime hover:text-black'
                            "
                            :data-testid="`guide-extra-${e.id}`"
                            @click="extra = extra === e.id ? null : e.id"
                        >
                            {{ e.label }}
                        </button>
                    </div>
                </div>
            </div>
        </aside>
        <ImageZoom :src="zoomSrc" alt="Material de facilitación" @close="zoomSrc = null" />
    </template>
</template>

<style scoped>
.nav {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    border-radius: var(--radius-md);
    border: 1px solid var(--border);
    background: transparent;
}
.nav:hover:not(:disabled) {
    background: var(--hx-lime);
    color: #000;
    color: var(--hx-lime);
}
.nav:disabled {
    opacity: 0.35;
}
.zoom-chip {
    position: absolute;
    right: 0.5rem;
    bottom: 0.5rem;
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    border-radius: 999px;
    border: 2px solid #000;
    background: var(--hx-lime);
    color: #000;
    padding: 0.15rem 0.6rem;
    font-size: 0.75rem;
    font-weight: 600;
}
</style>
