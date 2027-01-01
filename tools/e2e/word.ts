import { chromium, expect, test } from '@playwright/test'
import type { Browser, Frame, Page } from '@playwright/test'
import { spawn, spawnSync } from 'node:child_process'
import { X509Certificate } from 'node:crypto'
import { createServer as createHttpsServer } from 'node:https'
import type { Server as HttpsServer } from 'node:https'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { once } from 'node:events'
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import type { Host } from './fixture'
import { withHub } from './hub'
import { pluginDirectory } from './plugin-root'
import { hostFile, type Startup } from './startup'
import { cards } from './suggestions'

declare global { interface Window { WordHost: { ooxml(): Promise<string>; save(): Promise<void> } } }

const work = resolve('../../dist/e2e/word')
const logs = join(work, 'logs')
const runDir = join(work, 'run')
const doc = join(runDir, 'category-filters-check.docx')
const paneDir = join(work, 'pane')
const labDir = join(work, 'lab')
const plugin = pluginDirectory('word')
const req = createRequire(join(plugin, 'package.json'))
const Zip = createRequire(req.resolve('office-addin-debugging'))('adm-zip')

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.map': 'application/json; charset=utf-8',
}

function officeServer(): HttpsServer {
  const dir = join(homedir(), '.office-addin-dev-certs')
  const hint = 'Run bunx office-addin-dev-certs install in plugins/word to create a trusted localhost certificate, then retry.'
  const certPath = hostFile('STYLISTIC_E2E_TLS_CERT', join(dir, 'localhost.crt'), hint)
  const keyPath = hostFile('STYLISTIC_E2E_TLS_KEY', join(dir, 'localhost.key'), hint)
  const cert = readFileSync(certPath)
  const { validTo } = new X509Certificate(cert)
  if (Date.parse(validTo) <= Date.now()) throw Error(`STYLISTIC_E2E_TLS_CERT: ${certPath} expired ${validTo}. ${hint}`)
  return createHttpsServer({ cert, key: readFileSync(keyPath) })
}

async function freePort() {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const address = socket.address()
  await new Promise<void>(done => socket.close(() => done()))
  if (!address || typeof address === 'string' || address.port === 3012 || (address.port >= 41730 && address.port <= 41733)) {
    throw Error('Unsafe port')
  }
  return address.port
}

function build(startup: Startup) {
  mkdirSync(logs, { recursive: true })
  const steps: [string, string[]][] = [
    ['pane', ['node_modules/webpack/bin/webpack.js', '--mode', 'production', '--output-path', paneDir]],
    ['setup', ['node_modules/webpack/bin/webpack.js', '--mode', 'production', '--config', resolve('word/webpack.setup.config.cjs')]],
  ]
  for (const [name, args] of steps) {
    startup.log(`Build ${name}`)
    const result = spawnSync(process.execPath, args, { cwd: plugin, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
    writeFileSync(join(logs, `build-${name}.log`), output)
    if (result.error) throw result.error
    if (result.status !== 0) throw Error(`Word ${name} build exited ${result.status}; see ${join(logs, `build-${name}.log`)}`)
    startup.log(`Build ${name} done`)
  }
}

function safeJoin(base: string, relative: string) {
  const target = resolve(base, relative)
  return target.startsWith(resolve(base)) ? target : null
}

function readBody(req: IncomingMessage) {
  return new Promise<string>(resolveBody => {
    let raw = ''
    req.setEncoding('utf8')
    req.on('data', chunk => { raw += chunk })
    req.on('end', () => resolveBody(raw))
  })
}

interface WordSite {
  server: HttpsServer
  handle(req: IncomingMessage, res: ServerResponse, url: URL, token: string): Promise<boolean>
  arm(reset: boolean): void
  start(): void
  waitAction(action: string): Promise<string>
}

function createSite(): WordSite {
  mkdirSync(logs, { recursive: true })
  for (const name of ['access.log', 'api.log', 'lab.log']) appendFileSync(join(logs, name), '')
  const server = officeServer()
  let armed = false
  let started = false
  const waiters = new Map<string, ((body: string) => void)[]>()
  const logLine = (name: string, line: string) => appendFileSync(join(logs, name), `${new Date().toISOString()} ${line}\n`)
  const sendEmpty = (res: ServerResponse, status: number) => {
    res.writeHead(status, { 'Cache-Control': 'no-store' })
    res.end()
  }
  const sendText = (res: ServerResponse, status: number, type: string, body: string | Buffer) => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' })
    res.end(body)
  }
  const serveFile = (res: ServerResponse, file: string) => {
    try {
      sendText(res, 200, MIME[file.slice(file.lastIndexOf('.'))] ?? 'application/octet-stream', readFileSync(file))
    } catch {
      sendText(res, 404, 'text/plain', 'not found')
    }
  }
  const arm = (reset: boolean) => {
    armed = true
    started = false
    logLine('lab.log', reset ? 'reset mode armed' : 'seed mode armed')
  }
  const start = () => {
    if (!armed) return
    started = true
    logLine('lab.log', 'seed start signalled')
  }
  const waitingPage = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Stylistic seed waiting</title>
<script src="https://appsforoffice.microsoft.com/lib/1/hosted/office.js"></script></head>
<body><h1>Seed waiting</h1><pre id="log"></pre>
<script>(function(){var injected=false;function inject(){if(injected)return;injected=true;var s=document.createElement('script');s.src='/setup.js';s.onerror=function(){var l=document.getElementById('log');if(l)l.textContent='setup.js failed'};document.body.appendChild(s);}setInterval(async function(){try{if(!injected){var r=await fetch('/lab-seed-start',{cache:'no-store'});if(r.status===204)inject();return;}var n=await fetch('/lab-next',{cache:'no-store'});if(n.status===204)location.href='/taskpane.html';}catch(e){}},300);})();</script></body></html>`
  return {
    server, arm, start,
    waitAction(action) {
      return new Promise<string>(done => {
        waiters.set(action, [...(waiters.get(action) ?? []), done])
      })
    },
    async handle(req, res, url, token) {
      const pathname = decodeURIComponent(url.pathname)
      logLine('access.log', `${req.method} ${pathname}${url.search}`)
      if (pathname.startsWith('/api/v1/')) {
        logLine('api.log', `${req.method} ${pathname.slice('/api/v1'.length)}`)
        return false
      }
      if (pathname === '/health') {
        sendText(res, 200, 'text/plain', 'ok')
        return true
      }
      if (pathname === '/lab-arm-seed' && req.method === 'POST') {
        arm(url.searchParams.has('reset'))
        sendEmpty(res, 204)
        return true
      }
      if (pathname === '/lab-seed-start') {
        if (req.method === 'POST') {
          if (!armed) sendText(res, 409, 'text/plain', 'seed not armed')
          else {
            start()
            sendEmpty(res, 204)
          }
        } else if (started) sendEmpty(res, 204)
        else sendText(res, 409, 'text/plain', 'seed not started')
        return true
      }
      if (pathname === '/lab-next' && req.method === 'GET') {
        if (!armed) sendEmpty(res, 204)
        else sendText(res, 409, 'text/plain', 'seed still pending')
        return true
      }
      if (pathname === '/lab-log' && req.method === 'POST') {
        const action = (url.searchParams.get('action') || 'run').replace(/[^a-z0-9-]/gi, '')
        const body = await readBody(req)
        writeFileSync(join(logs, `lab-${action}.log`), body, 'utf8')
        logLine('lab.log', `action=${action} bytes=${body.length}`)
        if ((action === 'seed' || action === 'reset') && armed) {
          armed = false
          started = false
          logLine('lab.log', 'seed mode disarmed')
        }
        for (const done of waiters.get(action) ?? []) done(body)
        waiters.delete(action)
        sendEmpty(res, 204)
        return true
      }
      if (pathname === '/' || pathname === '/taskpane.html') {
        if (armed) {
          sendText(res, 200, MIME['.html'], waitingPage)
          return true
        }
        try {
          const html = readFileSync(join(paneDir, 'taskpane.html'), 'utf8')
            .replace('<head>', `<head><meta name="stylistic-hub-token" content="${token}">`)
            .replace('</body>', '<script src="/host.js"></script></body>')
          sendText(res, 200, MIME['.html'], html)
        } catch {
          sendText(res, 404, 'text/plain', 'not found')
        }
        return true
      }
      if (['/setup.html', '/setup.js', '/setup.js.map', '/host.js', '/host.js.map'].includes(pathname)) {
        serveFile(res, join(labDir, pathname.slice(1)))
        return true
      }
      const relative = pathname.replace(/^\/+/, '') || 'taskpane.html'
      const target = safeJoin(paneDir, relative)
      if (!target) {
        sendText(res, 403, 'text/plain', 'forbidden')
        return true
      }
      serveFile(res, target)
      return true
    },
  }
}

function waitWithTimeout<T>(promise: Promise<T>, ms: number, message: string) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Error(message)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

async function wordSession(page: Page, origin: string, site: WordSite): Promise<Host> {
  const cdp = await page.context().newCDPSession(page)
  async function width(px: number) {
    const height = await page.evaluate(() => innerHeight)
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: px, height, deviceScaleFactor: 1, mobile: false })
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(px)
    test.info().annotations.push({ type: 'emulated width', description: `${px}px (CDP, not the Word splitter)` })
  }
  async function reset(): Promise<Frame> {
    const resetAction = site.waitAction('reset')
    site.arm(true)
    await page.goto(origin + '/taskpane.html?reset=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 20000 })
    site.start()
    const body = await waitWithTimeout(resetAction, 60000, 'Word reset timed out waiting for setup')
    if (!body.includes('ACTION seed PASS')) throw Error(`Word reset failed: ${body.trim()}`)
    await expect(page.locator('li[data-suggestion-id]')).toHaveCount(cards.length, { timeout: 30000 })
    await expect(page.locator('[data-action="inquire"]').first()).toBeVisible()
    await width(320)
    return page.mainFrame()
  }
  const parseOriginal = (xml: string) => page.evaluate(xml => {
    const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
    const parsed = new DOMParser().parseFromString(xml, 'application/xml')
    const body = parsed.getElementsByTagNameNS(ns, 'body')[0]
    if (!body) throw Error('Saved document has no WordprocessingML body')
    for (const insertion of Array.from(body.getElementsByTagNameNS(ns, 'ins'))) insertion.remove()
    return Array.from(body.getElementsByTagNameNS(ns, 'p'), paragraph =>
      Array.from(paragraph.getElementsByTagNameNS(ns, '*'))
        .filter(el => el.localName === 't' || el.localName === 'delText')
        .map(el => el.textContent).join('')
    ).join('\n').replace(/\n+$/, '')
  }, xml)
  async function savedText() {
    await page.evaluate(() => window.WordHost.save())
    return parseOriginal(new Zip(readFileSync(doc)).readAsText('word/document.xml'))
  }
  return {
    page, width, reset,
    async theme() { test.skip(true, 'Word reads Office.context.officeTheme only at startup. The user’s Office settings are not changed.') },
    text: async () => parseOriginal(await page.evaluate(() => window.WordHost.ooxml())),
    savedText,
  }
}

export async function withWord(startup: Startup, use: (host: Host) => Promise<void>) {
  mkdirSync(logs, { recursive: true })
  build(startup)
  const site = createSite()
  const cdp = await freePort()
  const launchScript = resolve('word/launch-one-window.ps1')
  const stopScript = resolve('word/stop-word-button.ps1')
  let browser: Browser | undefined
  try {
    await withHub(async (origin, _token) => {
      startup.log(`Launch Word over ${origin} with CDP ${cdp}`)
      const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-File', launchScript, '-CdpPort', String(cdp)], {
        windowsHide: true
      })
      let output = ''
      child.stdout?.on('data', chunk => { output += String(chunk) })
      startup.watch(child)
      const [code] = await once(child, 'close') as [number | null, NodeJS.Signals | null]
      if (code !== 0) throw Error(`Word launch script exited ${code}; see ${join(logs, 'one-window.log')} and ${join(startup.dir, 'startup.log')}`)
      const summary = output.split(/\r?\n/).find(line => line.includes('ONE_WINDOW_OK'))
      if (!summary) throw Error(`Word launch script did not report ONE_WINDOW_OK; see ${join(logs, 'one-window.log')}`)
      startup.log(summary.trim())
      console.log(summary.trim())
      startup.log('Attach to lab WebView2 over CDP')
      browser = await chromium.connectOverCDP('http://127.0.0.1:' + cdp, { timeout: 10000 })
      const findPage = () => browser!.contexts().flatMap(context => context.pages())
        .find(target => target.url().startsWith(origin + '/taskpane.html'))
      await expect.poll(() => Boolean(findPage()), { timeout: 10000 }).toBe(true)
      const page = findPage()!
      startup.log('Ready')
      await use(await wordSession(page, origin, site))
    }, site)
  } finally {
    if (browser) await browser.close().catch(error => startup.log(`Browser close: ${String(error)}`))
    const stopped = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File', stopScript], { encoding: 'utf8' })
    startup.log(`Stop: ${stopped.stdout ?? ''}${stopped.stderr ?? ''}`)
    if (stopped.status !== 0) throw Error(`Word stop script exited ${stopped.status}; see ${join(logs, 'button-stop.log')}`)
    if (!(stopped.stdout ?? '').includes('lab manifest registered after cleanup: False')) {
      throw Error('Word stop script did not confirm lab manifest removal')
    }
    if ((stopped.stdout ?? '').includes('STILL RUNNING')) {
      throw Error('Word stop script left the owned Word process running')
    }
  }
}
