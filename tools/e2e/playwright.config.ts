import { defineConfig } from '@playwright/test'
import { resolve } from 'node:path'

// Playwright loads this file again in the worker.
const stamp = process.env.STYLISTIC_E2E_RUN ??= String(Date.now())
if (!/^\d+$/.test(stamp)) throw Error('Invalid run id')
const run = resolve('../../dist/e2e', stamp)

export default defineConfig({
  testMatch: 'pane.e2e.ts',
  workers: 1,
  maxFailures: 1,
  outputDir: run + '/tests',
  reporter: [['list'], ['json', { outputFile: run + '/results.json' }]],
  projects: [
    { name: 'obsidian' },
    // Reading inquiry context from Word can take a round trip per pending paragraph.
    { name: 'word', timeout: 180000, expect: { timeout: 15000 } }
  ]
})
