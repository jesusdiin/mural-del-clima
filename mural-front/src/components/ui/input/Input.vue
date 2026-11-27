<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { cn } from '@/utils/cn';

const props = defineProps<{ class?: HTMLAttributes['class'] }>();
const model = defineModel<string>({ default: '' });
</script>

<template>
    <input
        v-model="model"
        data-slot="input"
        :class="
            cn(
                'h-10 w-full min-w-0 rounded-md border border-border bg-card px-3 py-1 text-base text-foreground shadow-xs outline-none transition-[color,box-shadow] placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
                'focus-visible:border-hx-blue focus-visible:ring-[3px] focus-visible:ring-hx-blue/30',
                'aria-invalid:border-hx-red aria-invalid:ring-hx-red/20',
                props.class,
            )
        "
    />
</template>
