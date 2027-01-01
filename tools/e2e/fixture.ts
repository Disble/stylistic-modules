import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test as base } from '@playwright/test'
import type { Frame, Page } from '@playwright/test'
import { withHub } from './hub'
import { withObsidian } from './obsidian'
import { Startup } from './startup'

export interface Host {
  page: Page
  reset(): Promise<Frame>
  theme(value: 'light' | 'dark'): Promise<void>
  width(px: number): Promise<void>
  text(): Promise<string>
  savedText(): string | Promise<string>
}

export const test = base.extend<{ pane: Frame }, { host: Host }>({
  host: [async ({}, use, worker) => {
    const startup = new Startup(join(worker.project.outputDir, worker.project.name))
    try {
      startup.log('Start loopback Hub')
      if (worker.project.name === 'word') {
        const { withWord } = await import('./word')
        await withWord(startup, use)
      } else await withHub((origin, token) => withObsidian(startup, origin, token, use))
    } catch (error) {
      startup.log(String(error))
      throw error
    }
  }, { scope: 'worker', timeout: 300000 }],
  pane: async ({ host }, use, info) => {
    const lines: string[] = []
    const log = (message: { text(): string }) => lines.push(message.text())
    const error = (e: Error) => lines.push(e.stack ?? e.message)
    const { tracing } = host.page.context()
    await tracing.start({ screenshots: true, snapshots: true, sources: true })
    host.page.on('console', log).on('pageerror', error)
    let ready = false
    try {
      const pane = await host.reset()
      ready = true
      await use(pane)
    } finally {
      host.page.off('console', log).off('pageerror', error)
      const failed = !ready || (info.status !== 'skipped' && info.status !== info.expectedStatus)
      const passed = ready && info.status === 'passed' && info.status === info.expectedStatus
      try {
        if (failed) {
          writeFileSync(info.outputPath('console.txt'), lines.join('\n'))
          await info.attach('console', { path: info.outputPath('console.txt') })
          await host.page.screenshot({ path: info.outputPath('failure.png'), timeout: 3000 })
          await info.attach('failure', { path: info.outputPath('failure.png') })
        } else if (passed) {
          await host.page.screenshot({ path: info.outputPath('success.png'), timeout: 3000 })
          await info.attach('success', { path: info.outputPath('success.png') })
        }
      } finally {
        await tracing.stop(failed ? { path: info.outputPath('trace.zip') } : {})
        if (failed) await info.attach('trace', { path: info.outputPath('trace.zip') })
      }
    }
  }
})
