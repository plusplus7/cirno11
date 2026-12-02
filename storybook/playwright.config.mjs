import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(new URL('../.storybook/package.json', import.meta.url));
const { defineConfig } = require('@playwright/test');
const artifacts = resolve(process.env.STORYBOOK_QA_REPORT_DIR ?? 'output/storybook/checks');

export default defineConfig({
  testDir: './checks',
  testMatch: '**/*.browser.mjs',
  outputDir: resolve(artifacts, 'test-results'),
  forbidOnly: true,
  fullyParallel: true,
  workers: 2,
  reporter: [
    ['line'],
    ['json', { outputFile: resolve(artifacts, 'playwright.json') }],
    ['html', { outputFolder: resolve(artifacts, 'html'), open: 'never' }],
    ['./checks/coverage-reporter.mjs', { artifacts }],
  ],
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  use: {
    baseURL: process.env.STORYBOOK_QA_ORIGIN,
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    serviceWorkers: 'block',
  },
});
