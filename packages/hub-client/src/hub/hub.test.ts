import { describe, expect, it, vi } from 'vitest'
import { createHub, readToken } from './hub'
import { xhrRequest } from './hub.helpers'
import type { HttpRequest, HttpResponse } from './hub.types'

/** A hub reply with a status and a JSON body. */
function reply(status: number, body: unknown): HttpResponse {
  return { status: status, body: JSON.stringify(body) }
}

/** A transport that records every request and answers from a script keyed by `METHOD path`. */
function fake(answer: (request: HttpRequest, count: number) => HttpResponse | Error) {
  const seen: HttpRequest[] = []
  const counts: { [key: string]: number } = {}
  const request = function (req: HttpRequest): Promise<HttpResponse> {
    seen.push(req)
    const key = req.method + ' ' + req.url
    counts[key] = (counts[key] || 0) + 1
    const result = answer(req, counts[key] as number)
    return result instanceof Error ? Promise.reject(result) : Promise.resolve(result)
  }
  return { request: request, seen: seen }
}

/** A hub client over a scripted transport. */
function hubWith(
  answer: (request: HttpRequest, count: number) => HttpResponse | Error,
  waits: number[] = []
) {
  const transport = fake(answer)
  const hub = createHub({
    baseUrl: 'https://hub/api/v1',
    token: 'tok',
    request: transport.request,
    wait: function (ms: number) {
      waits.push(ms)
      return Promise.resolve()
    }
  })
  return { hub: hub, seen: transport.seen, waits: waits }
}

/** A running analysis as the hub returns it. */
const analysis = { id: 'a1', documentId: 'd', status: 'running', chunks: [], progress: null, profile: 'pending' }
/** A request body with a title. */
const body = { genre: 'general' as const, title: 'My book', chunks: [{ id: '0', text: 'Hola' }] }

describe('hub client', () => {
  it('checks the current bearer once without sending card data or a question', async () => {
    const t = hubWith(() => reply(200, { available: true }))
    expect(await t.hub.canInquire()).toBe(true)
    expect(t.seen).toStrictEqual([{
      method: 'GET', url: 'https://hub/api/v1/inquiries/availability',
      headers: { Accept: 'application/json', Authorization: 'Bearer tok' }
    }])
  })

  it('hides inquiries for older hubs, missing permission and unrecognized replies', async () => {
    for (const result of [reply(404, {}), reply(401, {}), reply(200, { available: 'true' })]) {
      const t = hubWith(() => result)
      expect(await t.hub.canInquire()).toBe(false)
      expect(t.seen).toHaveLength(1)
    }
  })

  it('treats no answer, 5xx, 408 and 429 as not final, and any other 4xx as a denial', async () => {
    for (const result of [new Error('offline'), reply(500, {}), reply(503, {}), reply(408, {}), reply(429, {})]) {
      const t = hubWith(() => result)
      await expect(t.hub.inquiryAvailability!()).rejects.toThrow()
      await expect(t.hub.canInquire()).rejects.toThrow()
    }
    for (const status of [400, 401, 403, 404]) {
      const t = hubWith(() => reply(status, {}))
      expect(await t.hub.inquiryAvailability!()).toStrictEqual({ available: false, progress: false })
      expect(await t.hub.canInquire()).toBe(false)
    }
  })

  it('sends the bearer token and a JSON body when it starts an analysis', () => {
    const t = hubWith(function (req) {
      return req.url.indexOf('/status') >= 0 ? reply(200, { version: '1.3.0', analysis: { ready: true } }) : reply(200, analysis)
    })
    return t.hub.start('doc 1', body).then(function (result) {
      const post = t.seen[t.seen.length - 1] as HttpRequest
      expect(post.method).toBe('POST')
      expect(post.url).toBe('https://hub/api/v1/documents/doc%201/analyses')
      expect(post.headers['Authorization']).toBe('Bearer tok')
      expect(post.headers['Content-Type']).toBe('application/json')
      expect(post.headers['Accept']).toBe('application/json')
      expect(JSON.parse(post.body as string)).toEqual(body)
      expect(result.id).toBe('a1')
    })
  })

  it('asks a first question with the card and excerpt, and the next one with the thread only', async () => {
    const answered = { threadId: 't1', answer: 'It repeats.' }
    const t = hubWith(() => reply(200, answered))
    const first = {
      question: 'Why?',
      card: {
        id: '0123456789abcdef',
        type: 'track-change' as const,
        category: 'Style',
        context: 'A quiet lake.',
        anchor: 'quiet',
        // Empty deletes the anchor; it must reach the hub.
        suggestedText: '',
        justification: 'Repeated.'
      },
      surrounding: { before: '', after: 'Dusk.' }
    }
    const next = { threadId: 't1', question: 'And if I keep it?' }

    expect(await t.hub.inquire(first)).toEqual(answered)
    expect(await t.hub.inquire(next)).toEqual(answered)

    expect(t.seen.map((sent) => [sent.method, sent.url, sent.headers['Authorization']])).toEqual([
      ['POST', 'https://hub/api/v1/inquiries', 'Bearer tok'],
      ['POST', 'https://hub/api/v1/inquiries', 'Bearer tok']
    ])
    expect(t.seen.map((sent) => JSON.parse(sent.body as string))).toEqual([first, next])
  })

  it('leaves a request without permission and an older reply exactly as they were', async () => {
    const t = hubWith(() => reply(200, { threadId: 't1', answer: 'It repeats.' }))
    const question = { threadId: 't1', question: 'Why?' }
    const answer = await t.hub.inquire(question)
    expect(t.seen[0]?.body).toBe(JSON.stringify(question))
    expect(answer).toStrictEqual({ threadId: 't1', answer: 'It repeats.' })
    expect(Object.keys(answer)).toStrictEqual(['threadId', 'answer'])
  })

  it('sends allowWeb only when the request carries it, in either variant', async () => {
    const t = hubWith(() => reply(200, { threadId: 't1', answer: 'It repeats.' }))
    const first = {
      question: 'Why?',
      card: {
        id: '0123456789abcdef', type: 'track-change' as const, category: 'Style',
        context: 'A quiet lake.', anchor: 'quiet', suggestedText: '', justification: 'Repeated.'
      },
      surrounding: { before: '', after: 'Dusk.' }
    }
    const next = { threadId: 't1', question: 'And if I keep it?' }
    await t.hub.inquire({ ...first, allowWeb: true })
    await t.hub.inquire({ ...next, allowWeb: true })
    expect(t.seen.map((sent) => sent.body)).toStrictEqual([
      JSON.stringify({ ...first, allowWeb: true }),
      JSON.stringify({ ...next, allowWeb: true })
    ])
  })

  it('keeps valid sources and activity, dropping malformed or unknown entries and non-http links', async () => {
    const specialist = { number: 1, title: 'Manual', url: 'https://example.org/manual', kind: 'specialist' as const }
    const web = { number: 2, title: 'Page', url: 'http://example.org/page', kind: 'web' as const, consultedAt: '10/03/2026' }
    const searched = { tool: 'search', query: 'blue', outcome: 'ok' as const, durationMs: 12 }
    const failed = { tool: 'fetch', query: 'https://example.org/page', outcome: 'error' as const, durationMs: 250 }
    const t = hubWith(() => reply(200, {
      threadId: 't1',
      answer: 'Because [1].',
      sources: [
        specialist,
        web,
        { number: 3, title: 'No', url: 'javascript:alert(1)', kind: 'web' },
        { number: 4, title: 'No', url: 'ftp://example.org/file', kind: 'specialist' },
        { number: 5, title: 'No', url: 'https://example.org/x', kind: 'unknown' },
        { number: '6', title: 'No', url: 'https://example.org/y', kind: 'web' },
        { number: 7, url: 'https://example.org/z', kind: 'web' },
        null
      ],
      activity: [
        searched,
        failed,
        { tool: 'x', query: 'q', outcome: 'maybe', durationMs: 1 },
        { tool: 'x', query: 'q', outcome: 'ok', durationMs: '1' },
        { tool: 'x', outcome: 'ok', durationMs: 1 },
        null
      ],
      webSuggested: true
    }))
    expect(await t.hub.inquire({ threadId: 't1', question: 'Why?' })).toStrictEqual({
      threadId: 't1', answer: 'Because [1].',
      sources: [specialist, web], activity: [searched, failed], webSuggested: true
    })
  })

  it('keeps only the first source when two share a number', async () => {
    const first = { number: 1, title: 'First', url: 'https://example.org/first', kind: 'specialist' as const }
    const duplicate = { number: 1, title: 'Second', url: 'https://example.org/second', kind: 'web' as const }
    const other = { number: 2, title: 'Other', url: 'https://example.org/other', kind: 'web' as const }
    const t = hubWith(() => reply(200, {
      threadId: 't1', answer: 'Because [1] and [2].', sources: [first, duplicate, other]
    }))
    expect(await t.hub.inquire({ threadId: 't1', question: 'Why?' })).toStrictEqual({
      threadId: 't1', answer: 'Because [1] and [2].', sources: [first, other]
    })
  })

  it('omits optional reply fields that are malformed and ignores a false web suggestion', async () => {
    const t = hubWith(() => reply(200, {
      threadId: 't1', answer: 'A', sources: 'x', activity: {}, webSuggested: false
    }))
    expect(await t.hub.inquire({ threadId: 't1', question: 'Why?' })).toStrictEqual({ threadId: 't1', answer: 'A' })
  })

  it('rejects a reply without a valid threadId and answer instead of turning it into a turn', async () => {
    for (const body of [null, {}, { threadId: 't1' }, { answer: 'A' }, { threadId: '', answer: 'A' }, { threadId: 4, answer: 'A' }]) {
      const t = hubWith(() => reply(200, body))
      await expect(t.hub.inquire({ threadId: 't1', question: 'Why?' })).rejects.toThrow()
      expect(t.seen).toHaveLength(1)
    }
  })

  it('never repeats a question by itself, because each one spends a model call', async () => {
    const question = { threadId: 't1', question: 'Why?' }
    const failed = hubWith(() => reply(500, { code: 'internal_error', detail: 'The model failed' }))
    const offline = hubWith(() => new Error('offline'))
    const noModel = hubWith(() => reply(409, { code: 'no_model', detail: 'Choose a model' }))

    await expect(failed.hub.inquire(question)).rejects.toMatchObject({ status: 500, message: 'The model failed' })
    await expect(offline.hub.inquire(question)).rejects.toThrow('offline')
    await expect(noModel.hub.inquire(question)).rejects.toMatchObject({ status: 409, code: 'no_model' })

    expect([failed, offline, noModel].map((t) => [t.seen.length, t.waits.length])).toEqual([
      [1, 0],
      [1, 0],
      [1, 0]
    ])
  })

  it('sends no Authorization header when the pane has no token', () => {
    const transport = fake(function () {
      return reply(200, { correctionInstructions: null, correctionInstructionsMaxLength: 2000 })
    })
    const hub = createHub({ baseUrl: 'https://hub/api/v1', token: '', request: transport.request })
    return hub.preferences().then(function () {
      expect(transport.seen[0]?.headers).toEqual({ Accept: 'application/json' })
    })
  })

  it('sends the title to a hub 1.3.0 or later, cut to 255 characters', () => {
    const t = hubWith(function (req) {
      return req.url.indexOf('/status') >= 0 ? reply(200, { version: '1.3.0', analysis: { ready: true } }) : reply(200, analysis)
    })
    const long = new Array(301).join('x')
    return t.hub.start('d', { genre: 'general', title: long, chunks: body.chunks }).then(function () {
      const sent = JSON.parse((t.seen[t.seen.length - 1] as HttpRequest).body as string)
      expect(sent.title).toBe(long.slice(0, 255))
    })
  })

  it('leaves the title out for a hub 1.2.9', () => {
    const t = hubWith(function (req) {
      return req.url.indexOf('/status') >= 0 ? reply(200, { version: '1.2.9', analysis: { ready: true } }) : reply(200, analysis)
    })
    return t.hub.start('d', body).then(function () {
      const sent = JSON.parse((t.seen[t.seen.length - 1] as HttpRequest).body as string)
      expect('title' in sent).toBe(false)
    })
  })

  it('retries a 500 three times with 1, 2 and 4 second waits, then fails', () => {
    const t = hubWith(function () {
      return reply(500, { detail: 'boom' })
    })
    return t.hub.poll('a1').then(
      function () {
        throw new Error('should reject')
      },
      function (error: Error & { status?: number }) {
        expect(t.seen.length).toBe(4)
        expect(t.waits).toEqual([1000, 2000, 4000])
        expect(error.message).toBe('boom')
        expect(error.status).toBe(500)
      }
    )
  })

  it('carries the problem code of a refusal', () => {
    const t = hubWith(function () {
      return reply(409, { code: 'no_model', detail: 'Choose a model.' })
    })
    return t.hub.poll('a1').then(
      function () {
        throw new Error('should reject')
      },
      function (error: Error & { status?: number; code?: string }) {
        expect(error.status).toBe(409)
        expect(error.code).toBe('no_model')
      }
    )
  })

  it('retries a 429 and succeeds when a later attempt works', () => {
    const t = hubWith(function (_req, count) {
      return count < 3 ? reply(429, { title: 'slow down' }) : reply(200, analysis)
    })
    return t.hub.poll('a1').then(function (result) {
      expect(result.id).toBe('a1')
      expect(t.seen.length).toBe(3)
      expect(t.waits).toEqual([1000, 2000])
    })
  })

  it('does not retry a 400', () => {
    const t = hubWith(function () {
      return reply(400, { detail: 'bad chunk' })
    })
    return t.hub.poll('a1').then(
      function () {
        throw new Error('should reject')
      },
      function (error: Error) {
        expect(t.seen.length).toBe(1)
        expect(t.waits).toEqual([])
        expect(error.message).toBe('bad chunk')
      }
    )
  })

  it('reports not ready when the status answer is not a status', () => {
    const t = hubWith(function () {
      return reply(200, { hello: 'proxy' })
    })
    return t.hub.status().then(function (status) {
      expect(status).toEqual({ ready: false, reason: 'No se pudo conectar con el hub: respuesta no reconocida' })
    })
  })

  it('reports not ready with the reason when the status request fails', () => {
    const t = hubWith(function () {
      return new Error('network down')
    })
    return t.hub.status().then(function (status) {
      expect(status.ready).toBe(false)
      expect(status.reason).toBe('No se pudo conectar con el hub: network down')
      expect(t.seen.length).toBe(1)
    })
  })

  it('reads readiness, reason and version from the status', () => {
    const t = hubWith(function () {
      return reply(200, { version: '1.4.0', analysis: { ready: false, reason: 'Sin modelo' } })
    })
    return t.hub.status().then(function (status) {
      expect(status).toEqual({ ready: false, reason: 'Sin modelo', version: '1.4.0' })
    })
  })

  it('sends the trimmed feedback comment, and none when it is blank', () => {
    const t = hubWith(function () {
      return reply(200, {})
    })
    return t.hub
      .feedback('s1', 'reject', '  no me gusta  ')
      .then(function () {
        return t.hub.feedback('s2', 'accept', '   ')
      })
      .then(function () {
        expect(JSON.parse(t.seen[0]?.body as string)).toEqual({ suggestionId: 's1', action: 'reject', comment: 'no me gusta' })
        expect(JSON.parse(t.seen[1]?.body as string)).toEqual({ suggestionId: 's2', action: 'accept' })
      })
  })

  it('reads and saves the preferences', () => {
    const kept = { correctionInstructions: 'vigila -mente', correctionInstructionsMaxLength: 4000 }
    const t = hubWith(function () {
      return reply(200, kept)
    })
    return t.hub
      .preferences()
      .then(function (read) {
        expect(read).toEqual(kept)
        return t.hub.savePreferences(null)
      })
      .then(function (saved) {
        expect(saved).toEqual(kept)
        expect(t.seen[0]?.method).toBe('GET')
        expect(t.seen[0]?.url).toBe('https://hub/api/v1/preferences')
        expect(t.seen[1]?.method).toBe('PUT')
        expect(JSON.parse(t.seen[1]?.body as string)).toEqual({ correctionInstructions: null })
        expect(t.seen[1]?.headers['Content-Type']).toBe('application/json')
      })
  })

  it('rejects a preferences call with the hub status', () => {
    const t = hubWith(function () {
      return { status: 401, body: JSON.stringify({ detail: 'token' }) }
    })
    return t.hub.preferences().then(
      function () {
        throw new Error('should reject')
      },
      function (error: { status?: number; message: string }) {
        expect(error.status).toBe(401)
        expect(error.message).toBe('token')
      }
    )
  })

  it('posts an apply failure and swallows every error', () => {
    const body = {
      suggestionId: 's1',
      documentId: 'd',
      reason: 'not-found' as const,
      stage: 'anchor' as const,
      message: 'm',
      addinVersion: '0.1.0',
      host: { platform: 'PC', version: '16.0' }
    }
    const ok = hubWith(function () {
      return reply(202, {})
    })
    const gone = hubWith(function () {
      return reply(404, { detail: 'no route' })
    })
    return ok.hub
      .reportApplyFailure(body)
      .then(function () {
        expect(ok.seen[0]?.method).toBe('POST')
        expect(ok.seen[0]?.url).toBe('https://hub/api/v1/diagnostics/apply-failures')
        expect(JSON.parse(ok.seen[0]?.body as string)).toEqual(body)
        return gone.hub.reportApplyFailure(body)
      })
      .then(function (result) {
        expect(result).toBeUndefined()
      })
  })

  it('posts cancel and feedback', () => {
    const t = hubWith(function () {
      return reply(200, analysis)
    })
    return t.hub
      .cancel('a 1')
      .then(function () {
        return t.hub.feedback('s1', 'accept')
      })
      .then(function () {
        expect(t.seen[0]?.url).toBe('https://hub/api/v1/analyses/a%201/cancel')
        expect(t.seen[0]?.method).toBe('POST')
        expect(t.seen[1]?.url).toBe('https://hub/api/v1/feedback')
        expect(JSON.parse(t.seen[1]?.body as string)).toEqual({ suggestionId: 's1', action: 'accept' })
      })
  })
})

describe('readToken', () => {
  function page(html: string): Document {
    return new DOMParser().parseFromString(html, 'text/html')
  }

  it('reads the token from the meta tag', () => {
    expect(readToken(page('<meta name="stylistic-hub-token" content=" abc ">'))).toBe('abc')
  })

  it('throws when the tag is missing or blank', () => {
    expect(function () {
      readToken(page('<p>none</p>'))
    }).toThrow(/token de Stylistic Hub/)
    expect(function () {
      readToken(page('<meta name="stylistic-hub-token" content="  ">'))
    }).toThrow(/token de Stylistic Hub/)
  })
})

describe('the request inside Internet Explorer 11', () => {
  /** Records what each request opened; Internet Explorer answers a repeated GET address from its cache. */
  function withFakeXhr(run: (opened: { method: string; url: string }[]) => Promise<void>): Promise<void> {
    const opened: { method: string; url: string }[] = []
    class FakeXhr {
      status = 200
      responseText = '{}'
      onload: (() => void) | null = null
      open(method: string, url: string) {
        opened.push({ method: method, url: url })
      }
      setRequestHeader() {}
      send() {
        if (this.onload) this.onload()
      }
    }
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    return run(opened).then(
      () => {
        vi.unstubAllGlobals()
      },
      (error) => {
        vi.unstubAllGlobals()
        throw error
      }
    )
  }

  it('gives every GET an address of its own, so a poll is never answered from the cache', () =>
    withFakeXhr(async (opened) => {
      const get: HttpRequest = { method: 'GET', url: 'https://hub/api/v1/analyses/a1', headers: {} }
      await xhrRequest(get)
      await xhrRequest(get)
      await xhrRequest({ method: 'GET', url: 'https://hub/api/v1/analyses?status=running', headers: {} })
      expect(opened[0]?.url).toMatch(/^https:\/\/hub\/api\/v1\/analyses\/a1\?_=\w+$/)
      expect(opened[1]?.url).toMatch(/^https:\/\/hub\/api\/v1\/analyses\/a1\?_=\w+$/)
      expect(opened[1]?.url).not.toBe(opened[0]?.url)
      expect(opened[2]?.url).toMatch(/^https:\/\/hub\/api\/v1\/analyses\?status=running&_=\w+$/)
    }))

  it('leaves the address of a POST as it is', () =>
    withFakeXhr(async (opened) => {
      await xhrRequest({ method: 'POST', url: 'https://hub/api/v1/feedback', headers: {}, body: '{}' })
      expect(opened).toEqual([{ method: 'POST', url: 'https://hub/api/v1/feedback' }])
    }))
})

describe('inquiry availability, progress and new reply fields', () => {
  const availabilityBody = {
    available: true,
    progress: true,
    models: [
      { id: 'a/one', name: 'Uno', provider: 'Proveedor A' },
      { id: 'b/two', name: 'Dos' },
      { id: 'd/four', name: 'Cuatro', provider: 7 },
      { id: '', name: 'No id' },
      { id: 'c/three', name: 7 },
      { name: 'No id field' },
      null
    ],
    defaultModel: 'b/two'
  }

  it('reads the availability details and keeps only the valid models', async () => {
    const t = hubWith(() => reply(200, availabilityBody))
    expect(await t.hub.inquiryAvailability!()).toStrictEqual({
      available: true,
      progress: true,
      models: [{ id: 'a/one', name: 'Uno', provider: 'Proveedor A' }, { id: 'b/two', name: 'Dos' }, { id: 'd/four', name: 'Cuatro' }],
      defaultModel: 'b/two'
    })
    expect(t.seen[0]?.method).toBe('GET')
    expect(t.seen[0]?.url).toBe('https://hub/api/v1/inquiries/availability')
  })

  it('keeps an older hub answer as available without progress or models, and drops a malformed default model', async () => {
    const older = hubWith(() => reply(200, { available: true }))
    expect(await older.hub.canInquire()).toBe(true)
    expect(await older.hub.inquiryAvailability!()).toStrictEqual({ available: true, progress: false })
    const odd = hubWith(() => reply(200, { available: true, progress: 'yes', models: 'none', defaultModel: 4 }))
    expect(await odd.hub.inquiryAvailability!()).toStrictEqual({ available: true, progress: false })
    expect(await odd.hub.canInquire()).toBe(true)
  })

  it('answers unavailable when the availability request is denied or not available', async () => {
    for (const result of [reply(401, {}), reply(403, {}), reply(200, { available: 'true' })]) {
      const t = hubWith(() => result)
      expect(await t.hub.inquiryAvailability!()).toStrictEqual({ available: false, progress: false })
      expect(await t.hub.canInquire()).toBe(false)
    }
  })

  it('sends progressId and model only after this hub announced them, in a first or a follow-up question', async () => {
    const announced = hubWith((req) =>
      req.method === 'GET'
        ? reply(200, { available: true, progress: true, models: [{ id: 'a/one', name: 'Uno' }], defaultModel: 'a/one' })
        : reply(200, { threadId: 't1', answer: 'A' })
    )
    await announced.hub.inquiryAvailability!()
    await announced.hub.inquire({ threadId: 't1', question: 'Why?', progressId: 'abcdefghijklmnop', model: 'a/one' })
    const first = {
      question: 'Why?',
      card: {
        id: '0123456789abcdef', type: 'track-change' as const, category: 'Style',
        context: 'A quiet lake.', anchor: 'quiet', suggestedText: '', justification: 'Repeated.'
      },
      surrounding: { before: '', after: 'Dusk.' },
      progressId: 'abcdefghijklmnop', model: 'a/one'
    }
    await announced.hub.inquire(first)
    expect(announced.seen.slice(1).map((sent) => JSON.parse(sent.body as string))).toStrictEqual([
      { threadId: 't1', question: 'Why?', progressId: 'abcdefghijklmnop', model: 'a/one' },
      first
    ])
  })

  it('strips progressId and model when the hub announced neither or was never asked', async () => {
    const older = hubWith((req) =>
      req.method === 'GET'
        ? reply(200, { available: true })
        : reply(200, { threadId: 't1', answer: 'A' })
    )
    await older.hub.canInquire()
    await older.hub.inquire({ threadId: 't1', question: 'Why?', progressId: 'abcdefghijklmnop', model: 'a/one' })
    expect(JSON.parse(older.seen[1]?.body as string)).toStrictEqual({ threadId: 't1', question: 'Why?' })

    const never = hubWith(() => reply(200, { threadId: 't1', answer: 'A' }))
    await never.hub.inquire({ threadId: 't1', question: 'Why?', progressId: 'abcdefghijklmnop', model: 'a/one' })
    expect(JSON.parse(never.seen[0]?.body as string)).toStrictEqual({ threadId: 't1', question: 'Why?' })

    const partial = hubWith((req) =>
      req.method === 'GET'
        ? reply(200, { available: true, models: [{ id: 'a/one', name: 'Uno' }] })
        : reply(200, { threadId: 't1', answer: 'A' })
    )
    await partial.hub.inquiryAvailability!()
    await partial.hub.inquire({ threadId: 't1', question: 'Why?', progressId: 'abcdefghijklmnop', model: 'a/one' })
    expect(JSON.parse(partial.seen[1]?.body as string)).toStrictEqual({ threadId: 't1', question: 'Why?', model: 'a/one' })
  })

  it('reads the steps and partial text of a progress id, dropping malformed steps and fields', async () => {
    const t = hubWith(() =>
      reply(200, {
        steps: [
          { kind: 'read_card', state: 'running', durationMs: 120 },
          { kind: 'search_web', state: 'ok', durationMs: 30, query: 'dato', result: '2 resultados' },
          { kind: 'write_answer', state: 'ok', durationMs: 10, query: 2, result: false },
          { kind: 'unknown', state: 'ok', durationMs: 1 },
          { kind: 'write_answer', state: 'maybe', durationMs: 1 },
          { kind: 'write_answer', state: 'ok', durationMs: -1 },
          null
        ],
        partial: 'Texto escrito'
      })
    )
    expect(await t.hub.inquiryProgress!('p-1 2')).toStrictEqual({
      steps: [
        { kind: 'read_card', state: 'running', durationMs: 120 },
        { kind: 'search_web', state: 'ok', durationMs: 30, query: 'dato', result: '2 resultados' },
        { kind: 'write_answer', state: 'ok', durationMs: 10 }
      ],
      partial: 'Texto escrito'
    })
    expect(t.seen[0]?.url).toBe('https://hub/api/v1/inquiries/progress/p-1%202')
    expect(t.seen[0]?.headers['Authorization']).toBe('Bearer tok')
  })

  it('returns no steps for an unknown or malformed progress reply and drops a malformed partial', async () => {
    for (const body of [{ steps: [] }, { steps: 'x' }, {}, null]) {
      const t = hubWith(() => reply(200, body))
      expect(await t.hub.inquiryProgress!('abcdefghijklmnop')).toStrictEqual({ steps: [] })
    }
    const odd = hubWith(() => reply(200, { steps: [], partial: 4 }))
    expect(await odd.hub.inquiryProgress!('abcdefghijklmnop')).toStrictEqual({ steps: [] })
  })

  it('stops one question with DELETE on its progress id and ignores the empty answer', async () => {
    const t = hubWith(() => ({ status: 204, body: '' }))
    expect(await t.hub.inquiryStop!('p-1 2')).toBeUndefined()
    expect(t.seen).toStrictEqual([{
      method: 'DELETE', url: 'https://hub/api/v1/inquiries/progress/p-1%202',
      headers: { Accept: 'application/json', Authorization: 'Bearer tok' }
    }])
  })

  it('keeps a valid elapsedMs of the question and drops a malformed one', async () => {
    const ok = hubWith(() => reply(200, {
      threadId: 't1', answer: 'A', elapsedMs: 4200,
      steps: [{ kind: 'write_answer', state: 'ok', durationMs: 1000 }]
    }))
    expect((await ok.hub.inquire({ threadId: 't1', question: 'Why?' })).elapsedMs).toBe(4200)
    for (const bad of [-1, '4200', null]) {
      const t = hubWith(() => reply(200, { threadId: 't1', answer: 'A', elapsedMs: bad }))
      expect(await t.hub.inquire({ threadId: 't1', question: 'Why?' })).toStrictEqual({ threadId: 't1', answer: 'A' })
    }
  })

  it('keeps source excerpts and steps, dropping malformed optional fields', async () => {
    const source = { number: 1, title: 'Manual', url: 'https://example.org/manual', kind: 'specialist' as const }
    const literal = 'Texto literal de la fuente.'
    const tooLong = new Array(282).join('x')
    const t = hubWith(() =>
      reply(200, {
        threadId: 't1',
        answer: 'A [1] [2] [3].',
        sources: [
          { ...source, excerpt: literal },
          { ...source, number: 2, excerpt: 42 },
          { ...source, number: 3, excerpt: tooLong }
        ],
        steps: [
          { kind: 'write_answer', state: 'ok', durationMs: 500 },
          { kind: 'search_rae', state: 'running', durationMs: 10, query: 'uso' },
          { kind: 'nope', state: 'ok', durationMs: 1 }
        ]
      })
    )
    const answer = await t.hub.inquire({ threadId: 't1', question: 'Why?' })
    expect(answer).toStrictEqual({
      threadId: 't1',
      answer: 'A [1] [2] [3].',
      sources: [
        { ...source, excerpt: literal },
        { ...source, number: 2 },
        { ...source, number: 3 }
      ],
      steps: [
        { kind: 'write_answer', state: 'ok', durationMs: 500 },
        { kind: 'search_rae', state: 'running', durationMs: 10, query: 'uso' }
      ]
    })
  })
})

describe('remembering what each hub announced', () => {
  const followUp = { threadId: 't1', question: 'Why?', progressId: 'abcdefghijklmnop', model: 'a/one' }
  const stripped = { threadId: 't1', question: 'Why?' }

  function client(baseUrl: string, token: string, answer: (request: HttpRequest) => HttpResponse) {
    const transport = fake(answer)
    const hub = createHub({ baseUrl: baseUrl, token: token, request: transport.request, wait: function () { return Promise.resolve() } })
    return { hub: hub, seen: transport.seen }
  }

  it('keeps the announcement for the same hub and token across clients without asking again', async () => {
    const url = 'https://hub-shared/api/v1'
    const announce = client(url, 'tok-shared', () => reply(200, {
      available: true, progress: true, models: [{ id: 'a/one', name: 'Uno' }]
    }))
    await announce.hub.inquiryAvailability!()
    expect(announce.seen).toHaveLength(1)

    const ask = client(url, 'tok-shared', () => reply(200, { threadId: 't1', answer: 'A' }))
    await ask.hub.inquire(followUp)
    expect(ask.seen).toHaveLength(1)
    expect(ask.seen[0]?.method).toBe('POST')
    expect(JSON.parse(ask.seen[0]?.body as string)).toStrictEqual(followUp)
  })

  it('keeps the answer of the last availability request started when two overlap', async () => {
    const url = 'https://hub-overlap/api/v1'
    const seen: HttpRequest[] = []
    let resolveOlder: (value: HttpResponse) => void = function () {}
    let resolveNewer: (value: HttpResponse) => void = function () {}
    let checks = 0
    const request = function (req: HttpRequest): Promise<HttpResponse> {
      seen.push(req)
      if (req.method === 'POST') return Promise.resolve(reply(200, { threadId: 't1', answer: 'A' }))
      checks++
      return new Promise<HttpResponse>(function (resolve) {
        if (checks === 1) resolveOlder = resolve
        else resolveNewer = resolve
      })
    }
    const options = {
      baseUrl: url,
      token: 'tok-overlap',
      request: request,
      wait: function () { return Promise.resolve() }
    }
    const older = createHub(options)
    const newer = createHub(options)
    const olderAnswer = older.inquiryAvailability!()
    const newerAnswer = newer.inquiryAvailability!()
    resolveNewer(reply(200, { available: true, progress: true, models: [{ id: 'a/one', name: 'Uno' }] }))
    await newerAnswer
    resolveOlder(reply(200, { available: true }))
    await olderAnswer
    const ask = createHub(options)
    await ask.inquire(followUp)
    expect(JSON.parse(seen[seen.length - 1]?.body as string)).toStrictEqual(followUp)
  })

  it('forgets the announcement for another token or another hub, and never sends the fields to an older hub', async () => {
    const url = 'https://hub-token/api/v1'
    const announce = client(url, 'tok-one', () => reply(200, {
      available: true, progress: true, models: [{ id: 'a/one', name: 'Uno' }]
    }))
    await announce.hub.inquiryAvailability!()

    const otherToken = client(url, 'tok-two', () => reply(200, { threadId: 't1', answer: 'A' }))
    await otherToken.hub.inquire(followUp)
    expect(JSON.parse(otherToken.seen[0]?.body as string)).toStrictEqual(stripped)

    const otherHub = client('https://hub-other/api/v1', 'tok-one', () => reply(200, { threadId: 't1', answer: 'A' }))
    await otherHub.hub.inquire(followUp)
    expect(JSON.parse(otherHub.seen[0]?.body as string)).toStrictEqual(stripped)

    const older = client('https://hub-older/api/v1', 'tok-old', (request) => reply(200, request.method === 'GET' ? { available: true } : { threadId: 't1', answer: 'A' }))
    await older.hub.inquiryAvailability!()
    await older.hub.inquire(followUp)
    expect(JSON.parse(older.seen[1]?.body as string)).toStrictEqual(stripped)
  })

  it('keeps only the announcement of the last hub and token asked, so an older pair is forgotten', async () => {
    const first = client('https://hub-last-a/api/v1', 'tok-last-a', () => reply(200, {
      available: true, progress: true, models: [{ id: 'a/one', name: 'Uno' }]
    }))
    await first.hub.inquiryAvailability!()
    const second = client('https://hub-last-b/api/v1', 'tok-last-b', () => reply(200, {
      available: true, progress: true, models: [{ id: 'b/two', name: 'Dos' }]
    }))
    await second.hub.inquiryAvailability!()

    const forgotten = client('https://hub-last-a/api/v1', 'tok-last-a', () => reply(200, { threadId: 't1', answer: 'A' }))
    await forgotten.hub.inquire(followUp)
    expect(JSON.parse(forgotten.seen[0]?.body as string)).toStrictEqual(stripped)
  })

  it('forgets the previous announcement when the same hub and token stops offering them', async () => {
    const url = 'https://hub-forget/api/v1'
    let announced: { available: boolean; progress?: boolean; models?: { id: string; name: string }[] } = { available: true, progress: true, models: [{ id: 'a/one', name: 'Uno' }] }
    const check = client(url, 'tok-forget', () => reply(200, announced))
    await check.hub.inquiryAvailability!()
    const ask = client(url, 'tok-forget', () => reply(200, { threadId: 't1', answer: 'A' }))
    await ask.hub.inquire(followUp)
    expect(JSON.parse(ask.seen[0]?.body as string)).toStrictEqual(followUp)
    announced = { available: true }
    await check.hub.inquiryAvailability!()
    await ask.hub.inquire(followUp)
    expect(JSON.parse(ask.seen[1]?.body as string)).toStrictEqual(stripped)
  })
})

describe('structured alternatives', () => {
  const first = {
    question: '¿Otra opción?',
    card: {
      id: '0123456789abcdef', type: 'track-change' as const, category: 'Style',
      context: 'La tía Bunny estaba borracha.', anchor: 'borracha', suggestedText: 'ebria', justification: 'Repeated.'
    },
    surrounding: { before: '', after: 'Dusk.' },
    alternatives: true as const
  }
  const followUp = { threadId: 't1', question: '¿Y la segunda?', alternatives: true as const }

  function clientWith(url: string, token: string, answer: (request: HttpRequest) => HttpResponse) {
    const transport = fake(answer)
    const hub = createHub({ baseUrl: url, token: token, request: transport.request, wait: function () { return Promise.resolve() } })
    return { hub: hub, seen: transport.seen }
  }

  it('announces alternatives only when the availability answer carries the literal true', async () => {
    for (const value of ['true', 1, false, null, undefined]) {
      const t = hubWith(() => reply(200, { available: true, progress: true, alternatives: value }))
      const availability = await t.hub.inquiryAvailability!()
      expect(availability).toStrictEqual({ available: true, progress: true })
      expect(availability).not.toHaveProperty('alternatives')
    }
    const older = hubWith(() => reply(200, { available: true }))
    expect(await older.hub.inquiryAvailability!()).toStrictEqual({ available: true, progress: false })
    const announced = hubWith(() => reply(200, { available: true, progress: true, alternatives: true }))
    expect(await announced.hub.inquiryAvailability!()).toStrictEqual({
      available: true, progress: true, alternatives: true
    })
  })

  it('sends alternatives true in first and follow-up questions only after the announcement', async () => {
    const url = 'https://hub-alternatives/api/v1'
    const announced = clientWith(url, 'tok-alternatives', (req) =>
      req.method === 'GET'
        ? reply(200, { available: true, progress: true, alternatives: true })
        : reply(200, { threadId: 't1', answer: 'A' })
    )
    await announced.hub.inquiryAvailability!()
    await announced.hub.inquire(followUp)
    await announced.hub.inquire(first)
    expect(announced.seen.slice(1).map((sent) => JSON.parse(sent.body as string))).toStrictEqual([followUp, first])

    const never = clientWith('https://hub-no-alternatives/api/v1', 'tok-never', () =>
      reply(200, { threadId: 't1', answer: 'A' })
    )
    await never.hub.inquire({ threadId: 't1', question: 'Why?', alternatives: true } as never)
    expect(never.seen[0]?.body).toBe(JSON.stringify({ threadId: 't1', question: 'Why?' }))

    const older = clientWith('https://hub-older-alternatives/api/v1', 'tok-older', (req) =>
      req.method === 'GET'
        ? reply(200, { available: true, progress: true })
        : reply(200, { threadId: 't1', answer: 'A' })
    )
    await older.hub.inquiryAvailability!()
    await older.hub.inquire(followUp)
    expect(older.seen[1]?.body).toBe(JSON.stringify({ threadId: 't1', question: '¿Y la segunda?' }))
  })

  it('keeps valid alternatives in the reply and ignores a missing or malformed field', async () => {
    const valid = {
      title: 'Otras formas de decirlo',
      options: [
        { intent: 'Mantiene el tono coloquial.', text: 'La tía Bunny estaba ebria.' },
        { intent: 'Usa una palabra más precisa.', text: 'La tía Bunny estaba embriagada.' }
      ]
    }
    const withAlternatives = hubWith(() => reply(200, { threadId: 't1', answer: 'A', alternatives: valid }))
    expect(await withAlternatives.hub.inquire({ threadId: 't1', question: 'Why?' })).toStrictEqual({
      threadId: 't1', answer: 'A', alternatives: valid
    })

    const without = hubWith(() => reply(200, { threadId: 't1', answer: 'A' }))
    const plain = await without.hub.inquire({ threadId: 't1', question: 'Why?' })
    expect(plain).toStrictEqual({ threadId: 't1', answer: 'A' })
    expect(plain).not.toHaveProperty('alternatives')

    const partial = hubWith(() => reply(200, {
      threadId: 't1', answer: 'A',
      alternatives: { title: 'Otra', options: [{ intent: 'Válida.', text: 'Texto.' }, { intent: 'Sin texto.' }, null] }
    }))
    expect(await partial.hub.inquire({ threadId: 't1', question: 'Why?' })).toStrictEqual({
      threadId: 't1', answer: 'A', alternatives: { title: 'Otra', options: [{ intent: 'Válida.', text: 'Texto.' }] }
    })

    const malformed = [
      'texto', [], {},
      { options: [{ intent: 'Sin título.', text: 'Texto.' }] },
      { title: '', options: [{ intent: 'Título vacío.', text: 'Texto.' }] },
      { title: 'Otra', options: [] },
      { title: 'Otra', options: [{ intent: 'Sin texto.' }] },
      { title: 'Otra', options: [{ intent: 'Texto vacío.', text: '' }] }
    ]
    for (const alternatives of malformed) {
      const t = hubWith(() => reply(200, { threadId: 't1', answer: 'A', alternatives: alternatives }))
      const answer = await t.hub.inquire({ threadId: 't1', question: 'Why?' })
      expect(answer).toStrictEqual({ threadId: 't1', answer: 'A' })
      expect(answer).not.toHaveProperty('alternatives')
    }
  })
})

describe('proposal text and origin', () => {
  const followUp = { threadId: 't1', question: '¿Y ahora?', currentText: 'turquesa' }
  const proposal = { text: 'turquesa', origin: 'alternative' as const }

  function clientWith(url: string, token: string, answer: (request: HttpRequest) => HttpResponse) {
    const transport = fake(answer)
    const hub = createHub({ baseUrl: url, token: token, request: transport.request, wait: function () { return Promise.resolve() } })
    return { hub: hub, seen: transport.seen }
  }

  it('announces proposalText only when the availability answer carries the literal true', async () => {
    for (const value of ['true', 1, false, null, undefined]) {
      const t = hubWith(() => reply(200, { available: true, progress: true, proposalText: value }))
      const availability = await t.hub.inquiryAvailability!()
      expect(availability).toStrictEqual({ available: true, progress: true })
      expect(availability).not.toHaveProperty('proposalText')
    }
    const announced = hubWith(() => reply(200, { available: true, progress: true, proposalText: true }))
    expect(await announced.hub.inquiryAvailability!()).toStrictEqual({ available: true, progress: true, proposalText: true })
  })

  it('gates currentText and proposal on the announcement and keeps today bytes otherwise', async () => {
    const url = 'https://hub-proposal-text/api/v1'
    const announced = clientWith(url, 'tok-proposal-text', (req) => req.method === 'GET'
      ? reply(200, { available: true, progress: true, proposalText: true })
      : reply(200, { threadId: 't1', answer: 'A' }))
    await announced.hub.inquiryAvailability!()
    await announced.hub.inquire(followUp)
    await announced.hub.feedback('s1', 'accept', 'Bien.', proposal, true)
    expect(announced.seen.slice(1).map((sent) => JSON.parse(sent.body as string))).toStrictEqual([
      followUp,
      { suggestionId: 's1', action: 'accept', comment: 'Bien.', proposal, consulted: true }
    ])

    const old = clientWith('https://hub-no-proposal/api/v1', 'tok-no-proposal', (req) => req.method === 'GET'
      ? reply(200, { available: true, progress: true })
      : reply(200, { threadId: 't1', answer: 'A' }))
    await old.hub.inquiryAvailability!()
    await old.hub.inquire(followUp)
    await old.hub.feedback('s1', 'accept', undefined, proposal, true)
    expect(old.seen.slice(1).map((sent) => JSON.parse(sent.body as string))).toStrictEqual([
      { threadId: 't1', question: '¿Y ahora?' },
      { suggestionId: 's1', action: 'accept' }
    ])
  })
})
