import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHub } from '@stylistic/hub-client'
import type { HttpRequest, HttpResponse } from '@stylistic/hub-client'
import type { InquiryRequest } from '@stylistic/hub-client'
import type { Flow, FlowState } from '../../flow/flow.types'
import type { Item } from '../../domain/item/item.types'
import { createLocalPreferences } from '../../domain/preferences/preferences'
import { mountApp } from '../app/app'
import { stopAllInquiries } from './inquiryActions'

/** Builds a synthetic marked card. */
function item(id: string): Item {
  return {
    suggestion: {
      id: id, context: 'The ' + id + ' ship.', anchor: id, justification: 'Why ' + id, category: 'Style', severity: 'high',
      type: 'track-change', suggestedText: 'new ' + id
    },
    status: 'marked',
    tag: 'stylistic:track-change:' + id,
    target: { paragraph: 0, text: id, occurrence: 0, occurrences: 1 }
  }
}

/** A finished review with the cards given. */
function review(...items: Item[]): FlowState {
  return { phase: 'done', items: items }
}

/** A hub answer with a status and a JSON body. */
function reply(status: number, body: unknown): HttpResponse {
  return { status: status, body: JSON.stringify(body) }
}

/** Mounts the real pane over an injected hub transport. */
function mountWith(transport: (request: HttpRequest) => HttpResponse | Error) {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const seen: HttpRequest[] = []
  const hub = createHub({
    baseUrl: 'http://hub/api/v1',
    token: 'tok',
    request: function (request) {
      seen.push(request)
      const result = transport(request)
      return result instanceof Error ? Promise.reject(result) : Promise.resolve(result)
    },
    wait: function () { return Promise.resolve() }
  })
  let push: (state: FlowState) => void = function () {}
  const flow: Flow = {
    analyze: function () { return Promise.resolve() },
    restore: function () { return Promise.resolve(false) },
    clearLedger: function () { return Promise.resolve() },
    discardFailed: function () { return function () {} },
    retryQuery: function () { return Promise.resolve() },
    cancel: function () { return Promise.resolve() },
    resolve: function () { return Promise.resolve() },
    reveal: function () { return Promise.resolve() },
    updateSuggestion: function () { return Promise.resolve({ status: 'updated' as const }) }
  }
  const inquiries = {
    canInquire: hub.canInquire,
    inquiryAvailability: hub.inquiryAvailability!,
    inquiryProgress: hub.inquiryProgress,
    inquire: hub.inquire
  }
  mountApp(root, {
    createFlow: function (onState) { push = onState; return flow },
    hub: function () { throw new Error('no preferences') },
    inquiries: inquiries,
    prefs: createLocalPreferences({ get: function () { return undefined }, set: function () {} }),
    documentTitle: function () { return undefined },
    watchSelection: function () {}
  })
  return {
    root: root,
    push: function (state: FlowState) { push(state) },
    seen: seen,
    availabilityCalls: function () {
      return seen.filter(function (request) { return request.url.indexOf('/inquiries/availability') >= 0 }).length
    },
    posts: function () {
      return seen.filter(function (request) { return request.method === 'POST' && request.url.indexOf('/inquiries') >= 0 }).length
    }
  }
}

beforeEach(function () {
  vi.useFakeTimers()
  ;(window as unknown as { requestAnimationFrame: unknown }).requestAnimationFrame = function () { return 0 }
})

afterEach(function () {
  stopAllInquiries()
  document.body.innerHTML = ''
  vi.useRealTimers()
})

describe('asking again when the hub has no answer', () => {
  it('asks refused, refused, yes every five seconds and shows the entries by themselves', async function () {
    let calls = 0
    const h = mountWith(function (request) {
      if (request.url.indexOf('/inquiries/availability') < 0) return reply(404, {})
      calls++
      if (calls < 3) return new Error('refused')
      return reply(200, { available: true, progress: false })
    })
    const base = vi.getTimerCount()
    await vi.advanceTimersByTimeAsync(0)
    expect(h.availabilityCalls()).toBe(1)
    expect(vi.getTimerCount()).toBe(base)

    h.push(review(item('a')))
    await vi.advanceTimersByTimeAsync(0)
    expect(h.availabilityCalls()).toBe(2)
    expect(h.root.querySelector('.card-inquire')).toBeNull()
    expect(vi.getTimerCount()).toBe(base + 1)

    await vi.advanceTimersByTimeAsync(5000)
    expect(h.availabilityCalls()).toBe(3)
    expect(h.root.querySelectorAll('[data-suggestion-id="a"] .card-inquire .btn').length).toBe(1)
    expect(vi.getTimerCount()).toBe(base)
  })

  it('stops after a refused connection followed by 403 and leaves no timer', async function () {
    let calls = 0
    const h = mountWith(function (request) {
      if (request.url.indexOf('/inquiries/availability') < 0) return reply(404, {})
      calls++
      return calls === 1 ? new Error('refused') : reply(403, { detail: 'no' })
    })
    const base = vi.getTimerCount()
    h.push(review(item('a')))
    await vi.advanceTimersByTimeAsync(0)
    expect(h.availabilityCalls()).toBe(1)
    expect(vi.getTimerCount()).toBe(base + 1)

    await vi.advanceTimersByTimeAsync(5000)
    expect(h.availabilityCalls()).toBe(2)
    expect(h.root.querySelector('.card-inquire')).toBeNull()
    expect(vi.getTimerCount()).toBe(base)
    await vi.advanceTimersByTimeAsync(20000)
    expect(h.availabilityCalls()).toBe(2)
  })

  it('asks again after a 503 until the hub answers yes', async function () {
    let calls = 0
    const h = mountWith(function (request) {
      if (request.url.indexOf('/inquiries/availability') < 0) return reply(404, {})
      calls++
      return calls === 1 ? reply(503, { detail: 'restarting' }) : reply(200, { available: true, progress: false })
    })
    const base = vi.getTimerCount()
    h.push(review(item('a')))
    await vi.advanceTimersByTimeAsync(0)
    expect(h.availabilityCalls()).toBe(1)
    expect(vi.getTimerCount()).toBe(base + 1)

    await vi.advanceTimersByTimeAsync(5000)
    expect(h.availabilityCalls()).toBe(2)
    expect(h.root.querySelector('.card-inquire .btn')).not.toBeNull()
    expect(vi.getTimerCount()).toBe(base)
  })

  it('replaces the waiting chain when a new review arrives', async function () {
    let calls = 0
    const h = mountWith(function (request) {
      if (request.url.indexOf('/inquiries/availability') < 0) return reply(404, {})
      calls++
      return calls === 1 ? new Error('refused') : reply(200, { available: true, progress: false })
    })
    const base = vi.getTimerCount()
    h.push(review(item('a')))
    await vi.advanceTimersByTimeAsync(0)
    expect(h.availabilityCalls()).toBe(1)
    expect(vi.getTimerCount()).toBe(base + 1)

    h.push(review(item('b')))
    await vi.advanceTimersByTimeAsync(0)
    expect(h.availabilityCalls()).toBe(2)
    expect(h.root.querySelector('[data-suggestion-id="b"] .card-inquire .btn')).not.toBeNull()
    expect(vi.getTimerCount()).toBe(base)
    await vi.advanceTimersByTimeAsync(20000)
    expect(h.availabilityCalls()).toBe(2)
  })

  it('leaves no timer when the pane unloads during the wait', async function () {
    const h = mountWith(function () {
      return new Error('refused')
    })
    const base = vi.getTimerCount()
    h.push(review(item('a')))
    await vi.advanceTimersByTimeAsync(0)
    expect(h.availabilityCalls()).toBe(1)
    expect(vi.getTimerCount()).toBe(base + 1)

    stopAllInquiries()
    expect(vi.getTimerCount()).toBe(base)
    await vi.advanceTimersByTimeAsync(20000)
    expect(h.availabilityCalls()).toBe(1)
  })

  it('keeps a draft and an open conversation while the hub is gone, sends nothing, and lets the author ask once access returns', async function () {
    let calls = 0
    const asked: InquiryRequest[] = []
    const h = mountWith(function (request) {
      if (request.url.indexOf('/inquiries/availability') >= 0) {
        calls++
        if (calls === 1) return reply(200, { available: true, progress: false })
        if (calls === 2) return new Error('refused')
        return reply(200, { available: true, progress: false })
      }
      if (request.method === 'POST') {
        asked.push(JSON.parse(request.body as string) as InquiryRequest)
        return reply(200, { threadId: 't1', answer: 'Porque sí.' })
      }
      return reply(404, {})
    })
    h.push(review(item('a')))
    await vi.advanceTimersByTimeAsync(0)
    expect(h.root.querySelector('.card-inquire .btn')).not.toBeNull()

    ;(h.root.querySelector('[data-suggestion-id="a"] .card-inquire .btn') as HTMLButtonElement).click()
    const box = h.root.querySelector('.inquiry textarea') as HTMLTextAreaElement
    box.value = '¿Por qué?'
    box.dispatchEvent(new Event('input'))

    h.push(review(item('a')))
    await vi.advanceTimersByTimeAsync(0)
    expect(h.root.querySelector('.inquiry')).not.toBeNull()
    expect(box.value).toBe('¿Por qué?')
    const send = h.root.querySelector('.inquiry-composer .btn-primary') as HTMLButtonElement
    expect(send.disabled).toBe(true)
    send.click()
    expect(asked).toEqual([])
    expect(h.posts()).toBe(0)

    await vi.advanceTimersByTimeAsync(5000)
    expect(h.root.querySelector('.inquiry')).not.toBeNull()
    expect(box.value).toBe('¿Por qué?')
    expect(send.disabled).toBe(false)
    send.click()
    await vi.advanceTimersByTimeAsync(0)
    expect(asked).toHaveLength(1)
    expect(asked[0]).toMatchObject({ question: '¿Por qué?' })
  })

  it('offers Usar esta alternativa when Consultar arrives after a 503 retry and the inquiry is opened', async function () {
    let calls = 0
    const h = mountWith(function (request) {
      if (request.url.indexOf('/inquiries/availability') >= 0) {
        calls++
        return calls === 1 ? reply(503, { detail: 'restarting' }) : reply(200, { available: true, progress: false, alternatives: true })
      }
      if (request.method === 'POST' && request.url.indexOf('/inquiries') >= 0) {
        return reply(200, {
          threadId: 't1',
          answer: 'Respuesta.',
          alternatives: { title: 'Otras formas', options: [{ intent: 'Más directa.', text: 'Otra opción.' }] }
        })
      }
      return reply(404, {})
    })
    h.push(review(item('a')))
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(5000)
    expect(h.root.querySelector('[data-suggestion-id="a"] .card-inquire .btn')).not.toBeNull()
    ;(h.root.querySelector('[data-suggestion-id="a"] .card-inquire .btn') as HTMLButtonElement).click()
    const box = h.root.querySelector('.inquiry textarea') as HTMLTextAreaElement
    box.value = '¿Otra forma?'
    box.dispatchEvent(new Event('input'))
    ;(h.root.querySelector('.inquiry-composer .btn-primary') as HTMLButtonElement).click()
    await vi.advanceTimersByTimeAsync(0)
    expect(h.root.querySelector('.alt .use-alternative')).not.toBeNull()
  })
})
