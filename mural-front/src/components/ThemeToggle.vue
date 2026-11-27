<script setup lang="ts">
import { Moon, Sun } from '@lucide/vue';
import { storeToRefs } from 'pinia';
import { useThemeStore } from '@/stores/theme';

const store = useThemeStore();
const { theme } = storeToRefs(store);
</script>

<template>
    <button
        type="button"
        class="hx-icon"
        :aria-label="theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
        :title="theme === 'dark' ? 'Modo claro' : 'Modo oscuro'"
        data-testid="theme-toggle"
        @click="store.toggle()"
    >
        <Sun v-if="theme === 'dark'" class="size-5" />
        <Moon v-else class="size-5" />
    </button>
</template>
