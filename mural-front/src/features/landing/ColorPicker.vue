<script setup lang="ts">
import { PLAYER_COLORS } from '@/stores/preferences';

const model = defineModel<string>({ required: true });
</script>

<template>
    <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Color">
        <button
            v-for="color in PLAYER_COLORS"
            :key="color"
            type="button"
            role="radio"
            :aria-checked="model === color"
            :aria-label="color"
            class="size-7 rounded-full ring-offset-2 ring-offset-card transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            :class="model === color ? 'ring-2 ring-foreground scale-110' : ''"
            :style="{ backgroundColor: color }"
            @click="model = color"
        />
    </div>
</template>
