import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.PREPTRACK_TEST_PORT ?? 4173)
const baseURL = 'http://127.0.0.1:' + port

export default defineConfig({
  testDir: './tests/e2e',
  use: {
    ...devices['Pixel 7'],
    actionTimeout: 10000,
    baseURL,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port ' + port + ' --strictPort --bypass-lock',
    url: baseURL,
    env: { VITE_SUPABASE_URL: baseURL + '/__supabase', VITE_SUPABASE_PUBLISHABLE_KEY: 'fixture-publishable' },
    timeout: 60000,
    reuseExistingServer: false,
  },
})
