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
            class="size-7 rounded-full ring-offset-2 ring-offset-black transition-[transform,box-shadow] hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            :class="
                model === color
                    ? 'scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-card'
                    : ''
            "
            :style="{ backgroundColor: color }"
            @click="model = color"
        />
    </div>
</template>
