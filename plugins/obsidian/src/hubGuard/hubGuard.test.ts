import { describe, expect, it } from 'vitest'
import type { HttpRequest, HttpResponse } from '@stylistic/hub-client'
import { HUB_BASE_URL, HUB_ORIGIN } from '../hubAccess/hubAccess.constants'
import { createHubAccess } from './hubGuard'
import { expectedProof, tokenFrom } from './hubGuard.helpers'

/** An invented module token. */
const TOKEN = 'invented-module-token'

/** What the real hub answers to a proof request for `TOKEN`. */
async function correctProof(url: string): Promise<string> {
  return expectedProof(TOKEN, new URL(url).searchParams.get('nonce') ?? '')
}

/** An answer with a JSON body. */
const ok = (body: unknown, status = 200): HttpResponse => ({ status, body: JSON.stringify(body) })

/** A fake transport: records every request; the proof route answers as told, every other route as the hub would. */
function fakeHub(proofAnswer: (request: HttpRequest) => HttpResponse | Error | Promise<HttpResponse | Error> = async (request) => ok({ proof: await correctProof(request.url) })) {
  const seen: HttpRequest[] = []
  const send = async (request: HttpRequest): Promise<HttpResponse> => {
    seen.push(request)
    if (new URL(request.url).pathname === '/hub-proof') {
      const answer = await proofAnswer(request)
      if (answer instanceof Error) throw answer
      return answer
    }
    if (request.url.endsWith('/status')) return ok({ version: '1.14.0', analysis: { ready: true } })
    if (request.url.endsWith('/preferences')) return ok({ correctionInstructions: null })
    if (request.url.endsWith('/analyses')) return ok({ id: 'an-1', status: 'running', chunks: [] }, 202)
    return ok({})
  }
  const proofs = (): HttpRequest[] => seen.filter((request) => new URL(request.url).pathname === '/hub-proof')
  const apiCalls = (): HttpRequest[] => seen.filter((request) => new URL(request.url).pathname !== '/hub-proof')
  return { seen, send, proofs, apiCalls }
}

/** A start request body with invented note text. */
const START_BODY = { genre: 'general' as const, chunks: [{ id: '0', text: 'Texto inventado.' }] }

describe('createHubAccess', () => {
  it('talks to the constant loopback address and nowhere else', async () => {
    expect(HUB_BASE_URL).toBe('http://127.0.0.1:41732/api/v1')
    const fake = fakeHub()
    const hub = createHubAccess(fake.send).hubFor(TOKEN)
    await hub.status()
    await hub.start('doc-1', START_BODY)
    expect(fake.seen.length).toBeGreaterThan(0)
    for (const request of fake.seen) expect(request.url.startsWith(`${HUB_ORIGIN}/`)).toBe(true)
  })

  it('ignores an address kept in the stored data: it only reads the token', async () => {
    const stored = { token: `  ${TOKEN}\n`, hubUrl: 'https://evil.example', baseUrl: 'https://evil.example/api/v1', address: 'evil.example' }
    const fake = fakeHub()
    const hub = createHubAccess(fake.send).hubFor(tokenFrom(stored))
    await hub.status()
    await hub.start('doc-1', START_BODY)
    expect(fake.seen.length).toBeGreaterThan(2)
    for (const request of fake.seen) expect(request.url.startsWith(`${HUB_ORIGIN}/`)).toBe(true)
    expect(tokenFrom(null)).toBe('')
    expect(tokenFrom({ token: 5 })).toBe('')
  })

  it('sends the proof request first, with the module, a 64-hex nonce and no Authorization header', async () => {
    const fake = fakeHub()
    await createHubAccess(fake.send).hubFor(TOKEN).status()
    const first = fake.seen[0] as HttpRequest
    const url = new URL(first.url)
    expect(first.method).toBe('GET')
    expect(url.origin + url.pathname).toBe(`${HUB_ORIGIN}/hub-proof`)
    expect(url.searchParams.get('module')).toBe('stylistic-obsidian')
    expect(url.searchParams.get('nonce')).toMatch(/^[0-9a-f]{64}$/)
    expect(Object.keys(first.headers).map((name) => name.toLowerCase())).not.toContain('authorization')
  })

  it('sends no request that carries the token before a correct proof', async () => {
    const fake = fakeHub()
    await createHubAccess(fake.send).hubFor(TOKEN).status()
    const firstWithToken = fake.seen.findIndex((request) => 'Authorization' in request.headers)
    expect(firstWithToken).toBeGreaterThan(0)
    expect(new URL((fake.seen[0] as HttpRequest).url).pathname).toBe('/hub-proof')
    expect(fake.seen.slice(0, firstWithToken).some((request) => 'Authorization' in request.headers)).toBe(false)
    expect((fake.seen[firstWithToken] as HttpRequest).headers['Authorization']).toBe(`Bearer ${TOKEN}`)
  })

  it.each([
    ['a wrong proof', () => ok({ proof: 'ab'.repeat(32) })],
    ['a proof of the wrong length', () => ok({ proof: 'ab' })],
    ['an answer that is not a proof', () => ok({ hello: 'proxy' })],
    ['a body that is not JSON', () => ({ status: 200, body: '<html>' })],
    ['a non-200 answer', () => ok({ detail: 'nope' }, 401)]
  ])('sends nothing else and says the hub cannot be reached after %s', async (_name, answer) => {
    const fake = fakeHub(answer)
    const hub = createHubAccess(fake.send).hubFor(TOKEN)
    const status = await hub.status()
    expect(status.ready).toBe(false)
    expect(status.reason).toMatch(/^No se pudo conectar con el hub: /)
    await expect(hub.start('doc-1', START_BODY)).rejects.toThrow()
    expect(fake.apiCalls()).toEqual([])
    expect(fake.seen.every((request) => !('Authorization' in request.headers))).toBe(true)
    expect(fake.seen.some((request) => (request.body ?? '').includes('Texto inventado'))).toBe(false)
  })

  it('does not retry an impostor proof, and proves the hub again after a refused connection', async () => {
    const impostor = fakeHub(() => ok({ proof: 'ab'.repeat(32) }))
    await createHubAccess(impostor.send).hubFor(TOKEN).start('doc-1', START_BODY).catch(() => undefined)
    expect(impostor.proofs()).toHaveLength(1)
    expect(impostor.apiCalls()).toEqual([])

    let down = true
    const fake = fakeHub(async (request) => {
      if (down) return new Error('network down')
      return ok({ proof: await correctProof(request.url) })
    })
    const hub = createHubAccess(fake.send).hubFor(TOKEN)
    await expect(hub.preferences()).rejects.toThrow('network down')
    expect(fake.apiCalls()).toEqual([])
    expect(fake.seen.every((request) => !('Authorization' in request.headers))).toBe(true)
    down = false
    await expect(hub.preferences()).resolves.toEqual({ correctionInstructions: null })
    const nonces = fake.proofs().map((request) => new URL(request.url).searchParams.get('nonce'))
    expect(nonces).toHaveLength(2)
    expect(new Set(nonces).size).toBe(2)
    expect(fake.apiCalls().map((request) => request.method)).toEqual(['GET'])
  })

  it('checks the proof once for ordinary reads and again, with a fresh nonce, before every analysis start', async () => {
    const fake = fakeHub()
    const hub = createHubAccess(fake.send).hubFor(TOKEN)
    await hub.status()
    await hub.preferences()
    expect(fake.proofs()).toHaveLength(1)
    await hub.start('doc-1', START_BODY)
    await hub.start('doc-1', START_BODY)
    const nonces = fake.proofs().map((request) => new URL(request.url).searchParams.get('nonce'))
    expect(nonces).toHaveLength(3)
    expect(new Set(nonces).size).toBe(3)
    const startIndex = fake.seen.findIndex((request) => request.method === 'POST')
    expect(new URL((fake.seen[startIndex - 1] as HttpRequest).url).pathname).toBe('/hub-proof')
  })

  it('checks the proof again when the token changes, and sends no note text when the new proof fails', async () => {
    const fake = fakeHub()
    const access = createHubAccess(fake.send)
    await access.hubFor(TOKEN).status()
    expect(fake.proofs()).toHaveLength(1)
    await access.hubFor('another-token').status().catch(() => undefined)
    expect(fake.proofs()).toHaveLength(2)
    expect(fake.seen.some((request) => request.headers['Authorization'] === 'Bearer another-token')).toBe(false)
  })

  it('still runs an ordinary flow after a correct proof: status, preferences and start', async () => {
    const fake = fakeHub()
    const hub = createHubAccess(fake.send).hubFor(TOKEN)
    expect(await hub.status()).toEqual({ ready: true, version: '1.14.0' })
    expect(await hub.preferences()).toEqual({ correctionInstructions: null })
    expect(await hub.start('doc-1', START_BODY)).toMatchObject({ id: 'an-1' })
    expect(fake.apiCalls().map((request) => request.method)).toEqual(['GET', 'GET', 'POST'])
  })
})

describe('expectedProof', () => {
  it('is the lowercase hex HMAC-SHA256 of "hub-proof:" + nonce keyed with the token text (vector computed apart with Python)', async () => {
    expect(await expectedProof(TOKEN, 'ab'.repeat(32))).toBe('ef4e105f9d941ead60cb98e34c7270dfdda97da22d879566e4e720748403905f')
  })
})
