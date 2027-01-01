import { createHmac } from 'node:crypto'
import { createServer } from 'node:http'
import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http'
import type { Server as HttpsServer } from 'node:https'
import { once } from 'node:events'

const token = 'synthetic-e2e-only'

export interface HubSite {
  server: HttpsServer
  handle(req: IncomingMessage, res: ServerResponse, url: URL, token: string): boolean | Promise<boolean>
}

export async function withHub(
  use: (origin: string, token: string) => Promise<void>,
  site?: HubSite
) {
  const handle: RequestListener = async (req, res) => {
    const url = new URL(req.url!, 'http://127.0.0.1')
    if (site && (await site.handle(req, res, url, token))) return
    const nonce = url.searchParams.get('nonce') ?? ''
    const reply = (body: unknown) => {
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(body))
    }
    switch (req.method + ' ' + url.pathname) {
      case 'GET /hub-proof':
        if (url.searchParams.get('module') !== 'stylistic-obsidian' || !/^[a-f0-9]{64}$/.test(nonce)) break
        return reply({ proof: createHmac('sha256', token).update('hub-proof:' + nonce).digest('hex') })
      case 'GET /api/v1/inquiries/availability':
        return reply({ available: true, progress: false, alternatives: true, proposalText: true })
      case 'POST /api/v1/feedback':
        return reply({ ok: true })
      case 'POST /api/v1/inquiries':
        return reply({
          threadId: 'synthetic', answer: 'Conviene revisar el contexto inmediato antes de aceptar la propuesta.',
          sources: [], activity: [], elapsedMs: 10,
          alternatives: { title: 'Otras opciones', options: [
            { intent: 'Más breve', text: 'expresión breve' }, { intent: 'Más formal', text: 'expresión formal' }
          ] }
        })
    }
    res.writeHead(404).end()
  }
  const server = site?.server ?? createServer()
  server.on('request', handle)
  try {
    server.listen(site ? 3012 : 41733, '127.0.0.1')
    await once(server, 'listening')
    await use(site ? 'https://localhost:3012' : 'http://127.0.0.1:41733', token)
  } finally {
    server.close()
    server.closeAllConnections()
  }
}
