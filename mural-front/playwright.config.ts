import { defineConfig, devices } from '@playwright/test';

/** Boots the realtime Worker and the Vite dev server, then runs two-client scenarios. */
export default defineConfig({
    testDir: './e2e',
    timeout: 60_000,
    fullyParallel: false,
    reporter: process.env.CI ? 'github' : 'list',
    use: {
        baseURL: 'http://localhost:5173',
        trace: 'retain-on-failure',
    },
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
    webServer: [
        {
            command: 'npm run dev -w mural-back',
            cwd: '..',
            url: 'http://localhost:8787/api/health',
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
        },
        {
            command: 'npm run dev',
            url: 'http://localhost:5173',
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
        },
    ],
});
