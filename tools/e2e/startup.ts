import type { Page } from '@playwright/test'
import type { ChildProcess } from 'node:child_process'
import { appendFileSync, mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

export function hostFile(variable: string, fallback: string, hint = '') {
  const file = process.env[variable] ?? fallback
  if (!statSync(file, { throwIfNoEntry: false })?.isFile()) throw Error(`${variable}: file not found: ${file}. ${hint}`.trim())
  return file
}

export class Startup {
  constructor(readonly dir: string) {
    mkdirSync(dir, { recursive: true })
  }

  log = (line: string) => appendFileSync(join(this.dir, 'startup.log'), `${new Date().toISOString()} ${line}\n`)

  watch(child: ChildProcess) {
    child.stdout?.on('data', data => this.log(String(data)))
    child.stderr?.on('data', data => this.log(String(data)))
    child.on('exit', (code, signal) => this.log(`PID ${child.pid} exited: ${code ?? signal}`))
    child.on('error', error => this.log(error.message))
  }

  async ready(page: Page, initialize: () => Promise<void>) {
    const consoleLine = (message: { text(): string }) => this.log(message.text())
    const pageError = (error: Error) => this.log(error.message)
    page.on('console', consoleLine).on('pageerror', pageError)
    try {
      await initialize()
      this.log('Ready')
    } catch (error) {
      await page.screenshot({ path: join(this.dir, 'startup.png'), timeout: 3000 }).catch(e => this.log(e.message))
      throw error
    } finally {
      page.off('console', consoleLine).off('pageerror', pageError)
    }
  }
}
