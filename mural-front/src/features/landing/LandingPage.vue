<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowRight, Plus } from '@lucide/vue';
import { participantNameSchema, roomCodeSchema, type Role } from '@mural/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createRoom, roomExists } from '@/multiplayer/rooms-api';
import { usePreferencesStore } from '@/stores/preferences';
import ColorPicker from './ColorPicker.vue';
import PaperStack from './PaperStack.vue';
import RolePicker from './RolePicker.vue';

const router = useRouter();
const route = useRoute();
const prefs = usePreferencesStore();

const role = ref<Role>('participant');
const joinCode = ref('');
const busy = ref<'create' | 'join' | null>(null);
const error = ref<string | null>(
    route.query.error === 'invalid_code' ? 'Ese código no es válido.' : null,
);

const nameValid = computed(() => participantNameSchema.safeParse(prefs.name).success);

async function onCreate(): Promise<void> {
    if (!nameValid.value) return;
    busy.value = 'create';
    error.value = null;
    try {
        const code = await createRoom();
        await router.push({ name: 'room', params: { code } });
    } catch {
        error.value = 'No se pudo crear la sala. ¿Está corriendo el servidor realtime?';
    } finally {
        busy.value = null;
    }
}

async function onJoin(): Promise<void> {
    const parsed = roomCodeSchema.safeParse(joinCode.value);
    if (!parsed.success) {
        error.value = 'El código tiene 6 caracteres (letras y números).';
        return;
    }
    if (!nameValid.value) return;
    busy.value = 'join';
    error.value = null;
    try {
        if (!(await roomExists(parsed.data))) {
            error.value = 'No existe ninguna sala con ese código.';
            return;
        }
        await router.push({ name: 'room', params: { code: parsed.data } });
    } catch {
        error.value = 'No se pudo contactar con el servidor realtime.';
    } finally {
        busy.value = null;
    }
}
</script>

<template>
    <main
        class="mx-auto grid min-h-full max-w-6xl items-center gap-12 px-6 py-12 md:grid-cols-[1fr_1.1fr] md:px-10"
    >
        <section class="flex flex-col gap-8">
            <header class="flex flex-col gap-3">
                <p class="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
                    Mural colaborativo · prototipo
                </p>
                <h1
                    class="text-4xl leading-[1.05] font-extrabold tracking-tight text-balance md:text-5xl"
                >
                    Construyamos el mural <span class="marker">juntos</span>.
                </h1>
                <p class="max-w-md text-muted-foreground">
                    Quien facilita crea la sala y reparte los lotes de tarjetas; el grupo las
                    acomoda sobre el papel en tiempo real.
                </p>
            </header>

            <div
                class="flex flex-col gap-5 rounded-xl border bg-card p-5 shadow-[0_2px_0_0_var(--border)]"
            >
                <label class="flex flex-col gap-2">
                    <span class="text-sm font-semibold">Tu nombre</span>
                    <Input
                        v-model="prefs.name"
                        maxlength="32"
                        :aria-invalid="!nameValid"
                        data-testid="name-input"
                    />
                </label>
                <div class="flex flex-col gap-2">
                    <span class="text-sm font-semibold">Tu color</span>
                    <ColorPicker v-model="prefs.color" />
                </div>

                <div class="h-px bg-border" />

                <div class="flex flex-col gap-2">
                    <span class="text-sm font-semibold">¿Cómo entras?</span>
                    <RolePicker v-model="role" />
                </div>

                <Button
                    v-if="role === 'facilitator'"
                    size="lg"
                    variant="accent"
                    :disabled="busy !== null || !nameValid"
                    data-testid="create-room"
                    @click="onCreate"
                >
                    <Plus /> {{ busy === 'create' ? 'Creando…' : 'Crear sala' }}
                </Button>

                <form v-else class="flex gap-2" @submit.prevent="onJoin">
                    <Input
                        v-model="joinCode"
                        placeholder="CÓDIGO"
                        maxlength="6"
                        autocomplete="off"
                        spellcheck="false"
                        aria-label="Código de sala"
                        class="font-mono tracking-[0.3em] uppercase"
                        data-testid="join-code"
                    />
                    <Button
                        type="submit"
                        variant="accent"
                        :disabled="busy !== null || !nameValid"
                        data-testid="join-room"
                    >
                        Unirse <ArrowRight />
                    </Button>
                </form>

                <p v-if="error" class="text-sm font-medium text-destructive" role="alert">
                    {{ error }}
                </p>
            </div>
        </section>

        <PaperStack class="hidden md:block" />
    </main>
</template>

<style scoped>
.marker {
    background: linear-gradient(
        transparent 58%,
        color-mix(in oklch, var(--accent) 55%, transparent) 58% 88%,
        transparent 88%
    );
    padding: 0 0.1em;
}
</style>
