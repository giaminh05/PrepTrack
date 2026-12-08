import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  use: {
    ...devices['Pixel 7'],
    actionTimeout: 10000,
    baseURL: 'http://127.0.0.1:4173',
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:4173',
    env: { VITE_SUPABASE_URL: 'http://127.0.0.1:4173/__supabase', VITE_SUPABASE_PUBLISHABLE_KEY: 'fixture-publishable' },
    timeout: 60000,
    reuseExistingServer: false,
  },
})
