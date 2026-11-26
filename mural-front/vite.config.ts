import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

const REALTIME_DEV_TARGET = 'http://localhost:8787';

export default defineConfig({
    plugins: [vue(), tailwindcss()],
    resolve: {
        alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
        port: 5173,
        strictPort: true,
        // Same-origin in dev: the realtime Worker is reached through Vite.
        proxy: {
            '/api': { target: REALTIME_DEV_TARGET, changeOrigin: true },
            '/parties': { target: REALTIME_DEV_TARGET, changeOrigin: true, ws: true },
        },
    },
});
