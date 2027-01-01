import { writeFileSync } from 'node:fs'
import { test as base } from '@playwright/test'
import type { Frame, Page } from '@playwright/test'
import { withHub } from './hub'
import { withObsidian } from './obsidian'

interface Host {
  page: Page
  reset(): Promise<Frame>
  theme(value: 'light' | 'dark'): Promise<void>
  width(px: number): Promise<void>
  text(): Promise<string>
  savedText(): string
}

export const test = base.extend<{ pane: Frame }, { host: Host }>({
  host: [async ({}, use) => {
    await withHub((origin, token) => withObsidian(origin, token, use))
  }, { scope: 'worker', timeout: 60000 }],
  pane: async ({ host }, use, info) => {
    const lines: string[] = []
    const log = (message: { text(): string }) => lines.push(message.text())
    const error = (e: Error) => lines.push(e.stack ?? e.message)
    host.page.on('console', log).on('pageerror', error)
    try {
      await use(await host.reset())
    } finally {
      host.page.off('console', log).off('pageerror', error)
      if (info.status !== info.expectedStatus) {
        writeFileSync(info.outputPath('console.txt'), lines.join('\n'))
        await info.attach('console', { path: info.outputPath('console.txt') })
        await host.page.screenshot({ path: info.outputPath('failure.png') })
        await info.attach('failure', { path: info.outputPath('failure.png') })
      }
    }
  }
})
