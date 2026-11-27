import { defineStore } from 'pinia';
import { ref, watch } from 'vue';

export type Theme = 'light' | 'dark';
const STORAGE_KEY = 'mural:theme';

function initial(): Theme {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Light (beige/white) or dark (black) HxNF theme. Applied as `.dark` on <html>. */
export const useThemeStore = defineStore('theme', () => {
    const theme = ref<Theme>(initial());

    function apply(t: Theme): void {
        document.documentElement.classList.toggle('dark', t === 'dark');
        document.documentElement.style.colorScheme = t;
    }
    apply(theme.value);

    watch(theme, (t) => {
        apply(t);
        localStorage.setItem(STORAGE_KEY, t);
    });

    function toggle(): void {
        theme.value = theme.value === 'dark' ? 'light' : 'dark';
    }

    return { theme, toggle };
});
