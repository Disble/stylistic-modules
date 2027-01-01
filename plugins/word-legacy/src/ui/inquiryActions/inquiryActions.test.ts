import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { InquiryReply, InquiryRequest } from '@stylistic/hub-client'
import type { Flow, FlowState } from '../../flow/flow.types'
import type { AppContext } from '../app/app.types'
import type { Item } from '../../domain/item/item.types'
import { createLocalPreferences } from '../../domain/preferences/preferences'
import { mountApp } from '../app/app'
import type { InquiryAvailability, InquiryDocument } from '@stylistic/core'
import { createInquiryState, detectInquiries, openInquiry, stopAllInquiries } from './inquiryActions'
import { entryOf } from './inquiryActions.helpers'

/** Builds a synthetic card marked in the document. */
function item(id: string, context: string, anchor: string, suggestedText = 'nuevo'): Item {
  return {
    suggestion: { id: id, context: context, anchor: anchor, justification: 'Porque sí', category: 'Style', severity: 'high', type: 'track-change', suggestedText: suggestedText },
    status: 'marked',
    tag: 'stylistic:track-change:' + id
  }
}

/** A finished review with the given cards. */
function review(...items: Item[]): FlowState {
  return { phase: 'done', items: items }
}

/** One question the fake hub received. */
interface Asked {
  body: InquiryRequest
  answer(reply: InquiryReply): Promise<void>
}

/** The mounted pane and what it recorded. */
interface Harness {
  root: HTMLElement
  push(state: FlowState): void
  asked: Asked[]
  reads: { count: number }
}

/** Lets the pending promises finish. */
function settle(): Promise<void> {
  return new Promise<void>(function (resolve) { setTimeout(resolve, 0) })
}

/** Mounts the real pane over a fake flow and inquiry transport. */
function mount(readInquiry?: () => InquiryDocument | Promise<InquiryDocument | undefined> | undefined): Promise<Harness> {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const h: Harness = { root: root, push: function () {}, asked: [], reads: { count: 0 } }
  const flow: Flow = {
    analyze: function () { return Promise.resolve() },
    restore: function () { return Promise.resolve(false) },
    clearLedger: function () { return Promise.resolve() },
    discardFailed: function () { return function () {} },
    retryQuery: function () { return Promise.resolve() },
    cancel: function () { return Promise.resolve() },
    resolve: function () { return Promise.resolve() },
    reveal: function () { return Promise.resolve() }
  }
  const inquiries = {
    canInquire: function () { return Promise.resolve(true) },
    inquire: function (body: InquiryRequest) {
      return new Promise<InquiryReply>(function (resolve) {
        h.asked.push({
          body: body,
          answer: function (reply) { resolve(reply); return settle() }
        })
      })
    },
    readInquiry: readInquiry
      ? function () { h.reads.count++; return readInquiry() }
      : undefined
  }
  mountApp(root, {
    createFlow: function (onState) { h.push = onState; return flow },
    hub: function () { throw new Error('no preferences') },
    inquiries: inquiries,
    prefs: createLocalPreferences({ get: function () { return undefined }, set: function () {} }),
    documentTitle: function () { return undefined },
    watchSelection: function () {}
  })
  return settle().then(function () { return h })
}

/** The element the selector finds. */
function one<T extends HTMLElement>(h: Harness, selector: string): T {
  const node = h.root.querySelector(selector)
  if (!node) throw new Error('nothing matches ' + selector)
  return node as T
}

/** Clicks Consultar on a card. */
function open(h: Harness, id: string): void {
  one(h, '[data-suggestion-id="' + id + '"] .card-inquire .btn').click()
}

/** The question box. */
function box(h: Harness): HTMLTextAreaElement {
  return one<HTMLTextAreaElement>(h, '.inquiry textarea')
}

/** Types and sends a question; returns the recorded request. */
function ask(h: Harness, text: string): Asked {
  box(h).value = text
  box(h).dispatchEvent(new Event('input'))
  one<HTMLButtonElement>(h, '.inquiry-composer .btn-primary').click()
  return h.asked[h.asked.length - 1] as Asked
}

beforeEach(function () {
  ;(window as unknown as { requestAnimationFrame: unknown }).requestAnimationFrame = function () { return 0 }
})

afterEach(function () {
  document.body.innerHTML = ''
})

describe('the document context of an inquiry', () => {
  it('sends the host paragraphs on the first question and only the thread afterwards', () => {
    const document = { paragraphs: ['Anterior.', '', 'Actual con ancla.', '', 'Siguiente.'], place: { paragraph: 2, from: 11, to: 16 } }
    return mount(function () { return document }).then(function (h) {
      const card = item('a', 'Actual con ancla.', 'ancla')
      h.push(review(card))
      return settle().then(function () {
      open(h, 'a')
      const pending = ask(h, 'Why?')
      expect(h.reads.count).toBe(1)
      expect(h.asked.length).toBe(1)
      expect(h.asked[0]?.body).toMatchObject({
        question: 'Why?',
        surrounding: { before: 'Anterior.\n\n\n\nActual con ', after: '.\n\n\n\nSiguiente.' }
      })
      return pending.answer({ threadId: 't1', answer: 'Because.' }).then(function () {
        const second = ask(h, 'And?')
        expect(h.reads.count).toBe(1)
        expect(h.asked[1]?.body).toStrictEqual({ threadId: 't1', question: 'And?' })
        return second.answer({ threadId: 't1', answer: 'Then.' })
      })
      })
    })
  })

  it('falls back to the card excerpt when the host read fails and still asks', () => {
    return mount(function () { throw new Error('no document') }).then(function (h) {
      h.push(review(item('a', 'The a ship.', 'a')))
      return settle().then(function () {
      open(h, 'a')
      ask(h, 'Why?')
      expect(h.asked.length).toBe(1)
      expect(h.asked[0]?.body).toMatchObject({
        question: 'Why?',
        surrounding: { before: 'The ', after: ' ship.' }
      })
      })
    })
  })
})


describe('the model and progress of a card', () => {
  const models = [{ id: 'a/one', name: 'Uno' }, { id: 'b/two', name: 'Dos' }]

  it('keeps the availability details the hub announces for the pane', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const ctx = {
      root,
      s: { current: { items: [] } },
      inquiry: createInquiryState(),
      render: function () {},
      env: {
        inquiries: {
          canInquire: function () { return Promise.resolve(true) },
          inquire: function () { return Promise.reject(new Error('no')) },
          inquiryAvailability: function () {
            return Promise.resolve({ available: true, progress: true, models: models, defaultModel: 'b/two' })
          }
        }
      }
    } as unknown as AppContext

    detectInquiries(ctx)

    return settle().then(function () {
      expect(ctx.inquiry).toMatchObject({
        available: true,
        progress: true,
        models: models,
        defaultModel: 'b/two'
      })
    })
  })

  it('asks again each time a review is shown or refreshed, keeping current access while the answer is pending', async function () {
    const root = document.createElement('div')
    document.body.appendChild(root)
    let available = true
    let checks = 0
    let answer: ((value: InquiryAvailability) => void) | undefined
    let immediate = true
    let push: (state: FlowState) => void = function () {}
    const flow: Flow = {
      analyze: function () { return Promise.resolve() },
      restore: function () { return Promise.resolve(false) },
      clearLedger: function () { return Promise.resolve() },
      discardFailed: function () { return function () {} },
      retryQuery: function () { return Promise.resolve() },
      cancel: function () { return Promise.resolve() },
      resolve: function () { return Promise.resolve() },
      reveal: function () { return Promise.resolve() }
    }
    const inquiries = {
      canInquire: function () { return Promise.resolve(available) },
      inquiryAvailability: function () {
        checks++
        if (immediate) return Promise.resolve({ available: available, progress: false })
        return new Promise<InquiryAvailability>(function (resolve) { answer = resolve })
      },
      inquire: function () { return Promise.reject(new Error('no')) }
    }
    mountApp(root, {
      createFlow: function (onState) { push = onState; return flow },
      hub: function () { throw new Error('no preferences') },
      inquiries: inquiries,
      prefs: createLocalPreferences({ get: function () { return undefined }, set: function () {} }),
      documentTitle: function () { return undefined },
      watchSelection: function () {}
    })
    await settle()
    push(review(item('a', 'The a ship.', 'a')))
    await settle()
    expect(root.querySelector('.card-inquire')).not.toBeNull()
    const before = checks
    immediate = false
    available = false
    push(review(item('a', 'The a ship.', 'a')))
    expect(checks).toBe(before + 1)
    expect(root.querySelector('.card-inquire')).not.toBeNull()
    answer!({ available: false, progress: false })
    await settle()
    expect(root.querySelector('.card-inquire')).toBeNull()
  })

  it('resumes the open waiting question when availability returns and keeps a closed card paused', async function () {
    vi.useFakeTimers()
    try {
      const root = document.createElement('div')
      document.body.appendChild(root)
      let available = true
      let push: (state: FlowState) => void = function () {}
      const progress = vi.fn(function () {
        return Promise.resolve([{ kind: 'read_card', state: 'running', durationMs: 100 }])
      })
      const flow: Flow = {
        analyze: function () { return Promise.resolve() },
        restore: function () { return Promise.resolve(false) },
        clearLedger: function () { return Promise.resolve() },
        discardFailed: function () { return function () {} },
        retryQuery: function () { return Promise.resolve() },
        cancel: function () { return Promise.resolve() },
        resolve: function () { return Promise.resolve() },
        reveal: function () { return Promise.resolve() }
      }
      const inquiries = {
        canInquire: function () { return Promise.resolve(available) },
        inquiryAvailability: function () {
          return Promise.resolve(available ? { available: true, progress: true } : { available: false, progress: false })
        },
        inquiryProgress: progress,
        inquire: function () { return new Promise<InquiryReply>(function () {}) }
      }
      mountApp(root, {
        createFlow: function (onState) { push = onState; return flow },
        hub: function () { throw new Error('no preferences') },
        inquiries: inquiries,
        prefs: createLocalPreferences({ get: function () { return undefined }, set: function () {} }),
        documentTitle: function () { return undefined },
        watchSelection: function () {}
      })
      await vi.advanceTimersByTimeAsync(0)
      push(review(item('a', 'The a ship.', 'a')))
      await vi.advanceTimersByTimeAsync(0)
      ;(root.querySelector('[data-suggestion-id="a"] .card-inquire .btn') as HTMLButtonElement).click()
      const box = root.querySelector('.inquiry textarea') as HTMLTextAreaElement
      box.value = 'Why?'
      box.dispatchEvent(new Event('input'))
      ;(root.querySelector('.inquiry-composer .btn-primary') as HTMLButtonElement).click()
      await vi.advanceTimersByTimeAsync(500)
      expect(progress).toHaveBeenCalledTimes(1)
      expect(root.querySelector('.step-line.live')).not.toBeNull()

      available = false
      push(review(item('a', 'The a ship.', 'a')))
      await vi.advanceTimersByTimeAsync(1000)
      expect(progress).toHaveBeenCalledTimes(1)

      available = true
      push(review(item('a', 'The a ship.', 'a')))
      await vi.advanceTimersByTimeAsync(0)
      await vi.advanceTimersByTimeAsync(500)
      expect(progress).toHaveBeenCalledTimes(2)
      expect(root.querySelector('.step-line.live')).not.toBeNull()

      ;(root.querySelector('.inquiry-head .btn') as HTMLButtonElement).click()
      await vi.advanceTimersByTimeAsync(500)
      const afterClose = progress.mock.calls.length
      push(review(item('a', 'The a ship.', 'a')))
      await vi.advanceTimersByTimeAsync(0)
      await vi.advanceTimersByTimeAsync(1000)
      expect(progress).toHaveBeenCalledTimes(afterClose)

      ;(root.querySelector('[data-suggestion-id="a"] .card-inquire .btn') as HTMLButtonElement).click()
      await vi.advanceTimersByTimeAsync(500)
      expect(progress).toHaveBeenCalledTimes(afterClose + 1)
    } finally {
      stopAllInquiries()
      vi.useRealTimers()
    }
  })

  it('ignores an older availability answer that arrives after a newer one', async function () {
    let resolveFirst: (value: InquiryAvailability) => void = function () {}
    let resolveSecond: (value: InquiryAvailability) => void = function () {}
    let checks = 0
    const ctx = {
      root: document.createElement('div'),
      inquiry: createInquiryState(),
      render: function () {},
      env: {
        inquiries: {
          canInquire: function () { return Promise.resolve(true) },
          inquire: function () { return Promise.reject(new Error('no')) },
          inquiryAvailability: function () {
            checks++
            return new Promise<InquiryAvailability>(function (resolve) {
              if (checks === 1) resolveFirst = resolve
              else resolveSecond = resolve
            })
          }
        }
      }
    } as unknown as AppContext
    detectInquiries(ctx)
    detectInquiries(ctx)
    resolveSecond({ available: false, progress: false })
    await settle()
    resolveFirst({ available: true, progress: true })
    await settle()
    expect(ctx.inquiry.available).toBe(false)
    expect(ctx.inquiry.progress).toBe(false)
  })

  it('passes the announced capabilities to the card session and sends a progressId on the first question', () => {
    const asked: InquiryRequest[] = []
    const ctx = {
      root: document.createElement('div'),
      inquiry: { ...createInquiryState(), available: true, progress: true, models: models, defaultModel: 'b/two' },
      render: function () {},
      env: {
        inquiries: {
          canInquire: function () { return Promise.resolve(true) },
          inquire: function (body: InquiryRequest) {
            asked.push(body)
            return Promise.resolve({ threadId: 't', answer: 'Sí.' })
          },
          inquiryProgress: function () { return Promise.resolve([]) }
        }
      }
    } as unknown as AppContext
    const card = item('a', 'The a ship.', 'a')
    const entry = entryOf(ctx, card, function () {})

    expect(entry.session.selectedModel).toBe('b/two')
    entry.session.edit('Why?')
    return entry.session.send()!.then(function () {
      const body = asked[0] as { progressId?: string }
      expect(body.progressId).toMatch(/^[A-Za-z0-9-]{16,64}$/)
    })
  })

  it('keeps the conversation when the review is refreshed with identical cards as new objects', function () {
    return mount().then(function (h) {
      h.push(review(item('a', 'The a ship.', 'a')))
      return settle().then(function () {
      open(h, 'a')
      const pending = ask(h, 'Why?')
      return pending.answer({ threadId: 't1', answer: 'Because.' }).then(function () {
        expect(one(h, '.answer .cited').textContent).toContain('Because.')

        h.push(review(item('a', 'The a ship.', 'a')))
        expect(one(h, '.answer .cited').textContent).toContain('Because.')

        ;(one<HTMLButtonElement>(h, '.inquiry-head .btn')).click()
        open(h, 'a')
        expect(one(h, '.answer .cited').textContent).toContain('Because.')
      })
      })
    })
  })

  it('sends nothing and polls nothing when permission is revoked while the document is read, and keeps the draft', async function () {
    vi.useFakeTimers()
    try {
      let allowed = true
      let finishRead: (document: InquiryDocument) => void = function () {}
      const documentRead = new Promise<InquiryDocument>(function (resolve) { finishRead = resolve })
      const asked: InquiryRequest[] = []
      const progress = vi.fn(function () { return Promise.resolve([]) })
      const ctx = {
        root: document.createElement('div'),
        inquiry: { ...createInquiryState(), available: true, progress: true },
        render: function () {},
        env: {
          inquiries: {
            canInquire: function () { return Promise.resolve(allowed) },
            inquiryAvailability: function () {
              return Promise.resolve(allowed ? { available: true, progress: true } : { available: false, progress: false })
            },
            inquire: function (request: InquiryRequest) {
              asked.push(request)
              return Promise.resolve({ threadId: 't', answer: 'Sí.' })
            },
            inquiryProgress: progress,
            readInquiry: function () { return documentRead }
          }
        }
      } as unknown as AppContext
      const entry = entryOf(ctx, item('a', 'The a ship.', 'a'), function () {})
      document.body.appendChild(entry.panel.node)
      entry.panel.shown()
      const box = entry.panel.node.querySelector('textarea') as HTMLTextAreaElement
      box.value = 'Why?'
      box.dispatchEvent(new Event('input'))
      ;(entry.panel.node.querySelector('.inquiry-composer .btn-primary') as HTMLButtonElement).click()
      expect(entry.session.pending).toBe(true)

      allowed = false
      detectInquiries(ctx)
      await Promise.resolve()
      finishRead({ paragraphs: ['The a ship.'], place: { paragraph: 0, from: 4, to: 5 } })
      await Promise.resolve()
      await vi.advanceTimersByTimeAsync(600)

      expect(asked).toEqual([])
      expect(progress).not.toHaveBeenCalled()
      expect(entry.session.pending).toBe(false)
      expect(entry.session.draft).toBe('Why?')
      expect(box.value).toBe('Why?')
    } finally {
      vi.useRealTimers()
    }
  })

  it('leaves no running-time timer after stopAllInquiries tears the pane down', async function () {
    vi.useFakeTimers()
    try {
      const ctx = {
        root: document.createElement('div'),
        s: { current: { items: [item('a', 'The a ship.', 'a')] } },
        inquiry: { ...createInquiryState(), available: true, progress: true },
        render: function () {},
        env: {
          inquiries: {
            canInquire: function () { return Promise.resolve(true) },
            inquire: function () { return new Promise<InquiryReply>(function () {}) },
            inquiryProgress: function () { return Promise.resolve([]) }
          }
        }
      } as unknown as AppContext
      openInquiry(ctx, 'a')
      const panel = ctx.inquiry.open!.panel.node
      document.body.appendChild(panel)
      ctx.inquiry.open!.panel.shown()
      const box = panel.querySelector('textarea') as HTMLTextAreaElement
      box.value = 'Why?'
      box.dispatchEvent(new Event('input'))
      ;(panel.querySelector('.inquiry-composer .btn-primary') as HTMLButtonElement).click()
      await vi.advanceTimersByTimeAsync(600)
      // Let jsdom's own rendering frame from the last text update run before counting ours.
      await vi.advanceTimersByTimeAsync(20)
      expect(vi.getTimerCount()).toBeGreaterThan(0)

      stopAllInquiries()
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      stopAllInquiries()
      vi.useRealTimers()
    }
  })

  it('chooses a model for one card only and sends it with its next question', function () {
    const asked: InquiryRequest[] = []
    const ctx = {
      root: document.createElement('div'),
      inquiry: { ...createInquiryState(), available: true, progress: true, models: models, defaultModel: 'b/two' },
      render: function () {},
      env: {
        inquiries: {
          canInquire: function () { return Promise.resolve(true) },
          inquire: function (request: InquiryRequest) {
            asked.push(request)
            return Promise.resolve({ threadId: 't', answer: 'Sí.' })
          },
          inquiryProgress: function () { return Promise.resolve([]) }
        }
      }
    } as unknown as AppContext
    const entry = entryOf(ctx, item('a', 'The a ship.', 'a'), function () {})
    const select = entry.panel.node.querySelector('select') as HTMLSelectElement

    select.value = 'a/one'
    select.dispatchEvent(new Event('change'))

    expect(entry.session.selectedModel).toBe('a/one')
    entry.session.edit('Why?')
    return entry.session.send()!.then(function () {
      expect((asked[0] as { model?: string }).model).toBe('a/one')
    })
  })
})
