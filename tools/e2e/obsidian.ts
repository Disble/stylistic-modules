import { chromium, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { pluginDirectory } from './plugin-root'
import { hostFile, type Startup } from './startup'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { cards, documentText } from './suggestions'

const id = 'stylistic-obsidian'
const note = 'Nota sintética.md'
const plugin = pluginDirectory('obsidian')
const requirePlugin = createRequire(join(plugin, 'package.json'))

interface Obsidian {
  vault: { adapter: { getBasePath(): string } }
  changeTheme(name: string): void
  plugins: {
    plugins: Record<string, unknown>
    disablePlugin(id: string): Promise<void>
    enablePlugin(id: string): Promise<void>
  }
  workspace: {
    detachLeavesOfType(type: string): void
    rightSplit: { setSize(width: number): void }
    getLeavesOfType(type: string): { view: { editor: { getValue(): string; setValue(text: string): void } } }[]
  }
  commands: { executeCommandById(id: string): boolean }
}

declare global { interface Window { app: Obsidian } }

function prepare(origin: string, token: string) {
  const base = resolve('../../dist/e2e')
  mkdirSync(base, { recursive: true })
  const dir = mkdtempSync(join(base, 'session-'))
  const profile = join(dir, 'profile')
  const vault = join(dir, 'vault')
  const settings = join(vault, '.obsidian')
  const target = join(settings, 'plugins', id)
  mkdirSync(target, { recursive: true })
  mkdirSync(profile)
  const json = (file: string, value: unknown) => writeFileSync(file, JSON.stringify(value))
  json(join(profile, 'obsidian.json'), { vaults: { c0de000000000001: { path: vault, ts: Date.now(), open: true } } })
  json(join(settings, 'community-plugins.json'), [id])
  json(join(settings, 'appearance.json'), { theme: 'moonstone' })
  const leaf = { id: 'note', type: 'leaf', state: { type: 'markdown', state: { file: note, mode: 'source', source: false } } }
  json(join(settings, 'workspace.json'), {
    main: { id: 'main', type: 'split', direction: 'vertical', children: [{ id: 'tabs', type: 'tabs', children: [leaf] }] }, active: leaf.id
  })
  writeFileSync(join(vault, note), documentText)
  json(join(target, 'data.json'), { token })
  json(join(target, 'manifest.json'), { ...requirePlugin('./manifest.json'), version: requirePlugin('./package.json').version })
  copyFileSync(join(plugin, 'styles.css'), join(target, 'styles.css'))

  // Redirect the disposable bundle before Obsidian can load it, including on every re-enable.
  const bundle: string = requirePlugin('esbuild').buildSync({
    entryPoints: [join(plugin, 'src/main/main.ts')], bundle: true, platform: 'node', format: 'cjs',
    target: 'es2020', minify: true, write: false, define: { 'process.env.NODE_ENV': '"production"' },
    external: ['obsidian', 'electron', '@codemirror/*', '@lezer/*']
  }).outputFiles[0].text
  const installed = 'http://127.0.0.1:41732'
  const isolated = bundle.replaceAll(installed, origin)
  if (bundle === isolated || /:4173[012]\b/.test(isolated)) throw Error('Hub redirect failed; refusing to start')
  writeFileSync(join(target, 'main.js'), isolated)
  return { dir, profile, vault, target }
}

function session(page: Page, vault: string, target: string) {
  async function theme(value: 'dark' | 'light') {
    await page.evaluate(name => window.app.changeTheme(name), value === 'dark' ? 'obsidian' : 'moonstone')
    await page.locator('body.theme-' + value).waitFor()
  }
  async function width(px: number) {
    await page.evaluate(size => window.app.workspace.rightSplit.setSize(size), px)
    await expect.poll(() => page.frame({ url: 'about:srcdoc' })?.evaluate(() => innerWidth)).toBe(px)
  }
  const savedText = () => readFileSync(join(vault, note), 'utf8').replaceAll('\r\n', '\n')
  async function reset() {
    await page.evaluate(async ({ id, documentText }) => {
      const { workspace, plugins } = window.app
      workspace.detachLeavesOfType('stylistic-pane')
      await plugins.disablePlugin(id)
      const editor = workspace.getLeavesOfType('markdown')[0].view.editor
      if (editor.getValue() !== documentText) editor.setValue(documentText)
    }, { id, documentText })
    await expect.poll(savedText).toBe(documentText)
    await theme('light')
    writeFileSync(join(target, 'reviews.json'), JSON.stringify({ notes: { [note]: { documentId: 'synthetic', cards } } }))
    await page.evaluate(id => window.app.plugins.enablePlugin(id), id)
    await page.waitForFunction(id => !!window.app.plugins.plugins[id], id)
    await page.evaluate(id => window.app.commands.executeCommandById(id + ':open-pane'), id)
    await page.locator('iframe.stylistic-pane-frame').waitFor()
    await width(320)
    const pane = page.frame({ url: 'about:srcdoc' })!
    await expect(pane.locator('li[data-suggestion-id]')).toHaveCount(cards.length)
    await expect(pane.locator('[data-action="inquire"]').first()).toBeVisible()
    return pane
  }
  const text = () => page.evaluate(() => window.app.workspace.getLeavesOfType('markdown')[0].view.editor.getValue())
  return { page, reset, theme, width, text, savedText }
}

export async function withObsidian(startup: Startup, origin: string, token: string, use: (host: ReturnType<typeof session>) => Promise<void>) {
  const exe = hostFile('STYLISTIC_E2E_OBSIDIAN', join(process.env.LOCALAPPDATA!, 'Programs/Obsidian/Obsidian.exe'))
  startup.log('Prepare isolated vault and bundle')
  const { dir, profile, vault, target } = prepare(origin, token)
  startup.log('Launch Obsidian')
  const child = spawn(exe, [
    '--user-data-dir=' + profile, '--remote-debugging-port=0', '--disable-background-networking',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--proxy-server=http://127.0.0.1:0', '--start-minimized'
  ], { windowsHide: true, env: { ...process.env, APPDATA: dir, TEMP: dir, TMP: dir } })
  startup.watch(child)
  const stop = () => { if (child.exitCode === null && !child.killed) child.kill() }
  process.once('exit', stop)
  try {
    await once(child, 'spawn')
    startup.log(`PID ${child.pid}: wait for isolated CDP endpoint`)
    const portFile = join(profile, 'DevToolsActivePort')
    await expect(() => expect(readFileSync(portFile, 'utf8')).toMatch(/^\d+\r?\n\/devtools\/browser\//)).toPass({ timeout: 15000 })
    const [port, endpoint] = readFileSync(portFile, 'utf8').trim().split(/\r?\n/)
    if (!child.pid || child.exitCode !== null || /^4173[012]$/.test(port)) throw Error('Isolated profile not active')
    startup.log('Attach to isolated renderer on ' + port)
    const browser = await chromium.connectOverCDP('ws://127.0.0.1:' + port + endpoint, { timeout: 10000 })
    try {
      const findPage = () => browser.contexts().flatMap(context => context.pages()).find(p => p.url().startsWith('app://obsidian.md/index.html'))
      await expect.poll(() => !!findPage(), { timeout: 15000 }).toBe(true)
      const page = findPage()!
      await startup.ready(page, async () => {
        startup.log('Check synthetic vault')
        await page.waitForFunction(() => !!window.app?.vault?.adapter?.getBasePath(), null, { timeout: 8000 })
        expect(resolve(await page.evaluate(() => window.app.vault.adapter.getBasePath()))).toBe(vault)
        startup.log('Enable plugin and wait for editor')
        await page.getByRole('button', { name: 'Trust author and enable plugins' }).click({ timeout: 8000 })
        await page.waitForFunction(id => !!window.app.plugins.plugins[id] && window.app.workspace.getLeavesOfType('markdown').length > 0, id, { timeout: 10000 })
      })
      console.log('Isolated Obsidian PID', child.pid, 'CDP', port, 'Hub', origin)
      await use(session(page, vault, target))
    } finally {
      await browser.close()
    }
  } finally {
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit')
      stop()
      await exited
    }
    process.off('exit', stop)
  }
}
