import { createHmac } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'

const token = 'synthetic-e2e-only'

export async function withHub(use: (origin: string, token: string) => Promise<void>) {
  const server = createServer((req, res) => {
    const url = new URL(req.url!, 'http://127.0.0.1')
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
  })
  try {
    server.listen(41733, '127.0.0.1')
    await once(server, 'listening')
    await use('http://127.0.0.1:41733', token)
  } finally {
    server.close()
    server.closeAllConnections()
  }
}
