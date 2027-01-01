import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e', fullyParallel: true, workers: 4, timeout: 45_000, reporter: 'line',
  use: {
    baseURL: 'http://localhost:8799', viewport: { width: 1280, height: 760 }, actionTimeout: 8000,
    // Set CHROMIUM_PATH to use a browser that is already installed.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined, args: process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: { command: 'NODE_ENV=production PORT=8799 npx tsx e2e/server.ts', url: 'http://localhost:8799/api/health', reuseExistingServer: false, timeout: 20_000 },
});
