<script setup lang="ts">
import { RouterView } from 'vue-router';
import { useThemeStore } from '@/stores/theme';

// Applies the saved light/dark theme before anything renders.
useThemeStore();
</script>

<template>
    <RouterView />
</template>
