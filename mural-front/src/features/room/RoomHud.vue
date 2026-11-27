<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink } from 'vue-router';
import { Check, Copy, LogOut } from '@lucide/vue';
import { storeToRefs } from 'pinia';
import { useRoomUiStore } from '@/stores/room-ui';
import ThemeToggle from '@/components/ThemeToggle.vue';
import ConnectionBadge from './ConnectionBadge.vue';
import ParticipantList from './ParticipantList.vue';

const ui = useRoomUiStore();
const { code, status, participants, selfId } = storeToRefs(ui);
const copied = ref(false);

async function copyLink(): Promise<void> {
    await navigator.clipboard.writeText(window.location.href);
    copied.value = true;
    setTimeout(() => (copied.value = false), 1500);
}
</script>

<template>
    <!-- Overlay chrome kept to the edges so the mural stays the protagonist. -->
    <div
        class="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3"
    >
        <div class="hud-panel pointer-events-auto flex items-center gap-3 py-1.5 pr-1.5 pl-3">
            <RouterLink to="/" class="flex items-center" aria-label="Salir al inicio">
                <img
                    :src="`/brand/oaxaca-mark-black.webp`"
                    alt="HxNF Capítulo Oaxaca"
                    class="h-9 w-auto dark:hidden"
                    width="58"
                    height="36"
                />
                <img
                    :src="`/brand/oaxaca-mark-white.webp`"
                    alt="HxNF Capítulo Oaxaca"
                    class="hidden h-9 w-auto dark:block"
                    width="58"
                    height="36"
                />
            </RouterLink>
            <span class="h-8 w-px bg-border" />
            <div class="flex flex-col leading-tight">
                <span class="term-label !text-[0.6rem]">Sala</span>
                <span
                    class="text-base font-bold tracking-[0.25em] text-foreground"
                    data-testid="room-code"
                    >{{ code }}</span
                >
            </div>
            <button
                type="button"
                class="hx-btn ghost !py-1.5"
                :aria-label="copied ? 'Enlace copiado' : 'Copiar enlace'"
                @click="copyLink"
            >
                <Check v-if="copied" class="size-4 text-foreground" /><Copy v-else class="size-4" />
                <span class="hidden sm:inline">{{ copied ? 'Copiado' : 'Invitar' }}</span>
            </button>
            <RouterLink
                to="/"
                class="hx-icon !size-8 text-muted-foreground"
                aria-label="Salir de la sala"
                title="Salir de la sala"
            >
                <LogOut class="size-4" />
            </RouterLink>
        </div>

        <div class="hud-panel pointer-events-auto flex items-center gap-4 px-3 py-1.5">
            <ConnectionBadge :status="status" />
            <ParticipantList :participants="participants" :self-id="selfId" />
            <ThemeToggle />
        </div>
    </div>
</template>
