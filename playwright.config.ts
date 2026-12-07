import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: `http://localhost:${PORT}/mustrain/`,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Optional: point at a locally installed Chromium when browsers can't be downloaded.
        launchOptions: process.env.PW_CHROMIUM_PATH
          ? { executablePath: process.env.PW_CHROMIUM_PATH }
          : {},
      },
    },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    // Adds the test harness page (e2e/harness/data.html) to this build only (vite.config.ts).
    env: { MUSTRAIN_E2E_HARNESS: '1' },
    url: `http://localhost:${PORT}/mustrain/`,
    reuseExistingServer: !process.env.CI,
  },
});
