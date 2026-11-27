<script setup lang="ts">
import { Crown, Users } from '@lucide/vue';
import type { Role } from '@mural/shared';

const model = defineModel<Role>({ required: true });

const options: Array<{ value: Role; title: string; body: string; icon: typeof Crown }> = [
    {
        value: 'participant',
        title: 'Participar',
        body: 'Únete con un código y acomoda las tarjetas con tu grupo.',
        icon: Users,
    },
    {
        value: 'facilitator',
        title: 'Facilitar',
        body: 'Crea la sala y reparte los 5 lotes de tarjetas.',
        icon: Crown,
    },
];
</script>

<template>
    <div class="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Rol">
        <button
            v-for="o in options"
            :key="o.value"
            type="button"
            role="radio"
            :aria-checked="model === o.value"
            :data-testid="`role-${o.value}`"
            class="flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-[border-color,background-color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            :class="
                model === o.value
                    ? 'border-foreground bg-secondary shadow-[0_2px_0_0_var(--foreground)]'
                    : 'bg-card hover:bg-secondary/60'
            "
            @click="model = o.value"
        >
            <span class="flex items-center gap-2 text-sm font-bold">
                <component :is="o.icon" class="size-4" /> {{ o.title }}
            </span>
            <span class="text-xs text-muted-foreground">{{ o.body }}</span>
        </button>
    </div>
</template>
