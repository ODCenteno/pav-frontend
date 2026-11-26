import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:4321',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
    {
      name: 'Mobile Chrome',
      use: { ...devices['Pixel 5'] },
    },
    {
      name: 'Mobile Safari',
      use: { ...devices['iPhone 12'] },
    },
  ],
  webServer: {
    // Use `astro preview` (serves the production build) instead of `astro dev`.
    // In Astro 7 `astro dev` auto-backgrounds itself when there is no TTY
    // (CI / Playwright), so the CLI process exits immediately and Playwright
    // fails with "Process from config.webServer exited early". `astro preview`
    // serves real content. Since Astro 7.4 it also backgrounds itself when an
    // AI agent runs it; `--ignore-lock` keeps it in the foreground. Requires a
    // prior `pnpm build` (the e2e CI job runs it; locally build once first).
    command: 'pnpm preview --ignore-lock',
    url: 'http://localhost:4321',
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
});
