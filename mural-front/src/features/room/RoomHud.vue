<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink } from 'vue-router';
import { Check, Copy, LogOut } from '@lucide/vue';
import { storeToRefs } from 'pinia';
import { Button } from '@/components/ui/button';
import { useRoomUiStore } from '@/stores/room-ui';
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
            <RouterLink
                to="/"
                class="text-muted-foreground hover:text-foreground"
                aria-label="Salir de la sala"
            >
                <LogOut class="size-4 rotate-180" />
            </RouterLink>
            <div class="flex flex-col leading-tight">
                <span
                    class="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase"
                    >Sala</span
                >
                <span
                    class="font-mono text-base font-bold tracking-[0.2em]"
                    data-testid="room-code"
                    >{{ code }}</span
                >
            </div>
            <Button
                size="sm"
                variant="ghost"
                :aria-label="copied ? 'Enlace copiado' : 'Copiar enlace'"
                @click="copyLink"
            >
                <Check v-if="copied" /><Copy v-else />
                <span class="hidden sm:inline">{{ copied ? 'Copiado' : 'Invitar' }}</span>
            </Button>
        </div>

        <div class="hud-panel pointer-events-auto flex items-center gap-4 px-3 py-1.5">
            <ConnectionBadge :status="status" />
            <ParticipantList :participants="participants" :self-id="selfId" />
        </div>
    </div>

    <p
        class="hud-panel pointer-events-none absolute right-3 bottom-3 hidden max-w-xs px-3 py-1.5 text-xs text-muted-foreground xl:block"
    >
        Rueda para hacer zoom · Espacio + arrastrar para moverte mientras dibujas · traza de una
        tarjeta a otra para unirlas con una flecha
    </p>
</template>

<style scoped>
.hud-panel {
    border-radius: var(--radius-lg);
    border: 1px solid var(--border);
    background: var(--card);
    box-shadow: 0 2px 0 0 var(--border);
}
</style>
