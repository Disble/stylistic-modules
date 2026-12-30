import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { InquiryReply, InquiryRequest } from '@stylistic/hub-client'
import type { Flow, FlowState } from '../../flow/flow.types'
import type { AppContext } from '../app/app.types'
import type { Item } from '../../domain/item/item.types'
import { createLocalPreferences } from '../../domain/preferences/preferences'
import { mountApp } from '../app/app'
import { InquirySession } from '@stylistic/core'
import type { InquiryDocument } from '@stylistic/core'
import { chooseInquiryModel, createInquiryState, detectInquiries } from './inquiryActions'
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

  it('falls back to the card excerpt when the host read fails and still asks', () => {
    return mount(function () { throw new Error('no document') }).then(function (h) {
      h.push(review(item('a', 'The a ship.', 'a')))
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

  it('chooses a model for one card only and sends it with its next question', function () {
    const asked: InquiryRequest[] = []
    const session = new InquirySession(
      item('a', 'The a ship.', 'a').suggestion,
      { before: '', after: '' },
      function (request) {
        asked.push(request)
        return Promise.resolve({ threadId: 't', answer: 'Sí.' })
      },
      undefined,
      { models: models, defaultModel: 'b/two' }
    )
    const entry = {
      suggestion: session.card,
      session: session,
      panel: { node: document.createElement('div'), shown: function () {} }
    }
    const ctx = {
      inquiry: { ...createInquiryState(), entries: [entry], open: entry }
    } as unknown as AppContext

    chooseInquiryModel(ctx, 'a', 'a/one')

    expect(session.selectedModel).toBe('a/one')
    session.edit('Why?')
    return session.send()!.then(function () {
      expect((asked[0] as { model?: string }).model).toBe('a/one')
    })
  })
})
