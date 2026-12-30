import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { InquiryReply, InquiryRequest } from '@stylistic/hub-client'
import type { InquiryAvailability } from '@stylistic/core'
import type { Flow, FlowState } from '../../flow/flow.types'
import type { Item } from '../../domain/item/item.types'
import { createLocalPreferences } from '../../domain/preferences/preferences'
import { mountApp } from '../app/app'

/** Builds a synthetic marked card. */
function item(id: string): Item {
  return {
    suggestion: {
      id: id, context: 'The ' + id + ' ship.', anchor: id, justification: 'Why ' + id, category: 'Style', severity: 'high',
      type: 'track-change', suggestedText: 'new ' + id
    },
    status: 'marked',
    tag: 'stylistic:track-change:' + id
  }
}

/** A finished review with the cards given. */
function review(...items: Item[]): FlowState {
  return { phase: 'done', items: items }
}

/** Lets pending promises finish. */
function settle(): Promise<void> {
  return new Promise<void>(function (resolve) { setTimeout(resolve, 0) })
}

/** One mounted pane with a mutable availability answer and optional resolution snapshots. */
interface Mounted {
  root: HTMLElement
  push(state: FlowState): void
  probes: { count: number }
}

/** Mounts the real pane with an injected transport. */
function mountPane(
  availability: () => Promise<InquiryAvailability>,
  onResolve?: (id: string, action: 'accept' | 'reject', push: (state: FlowState) => void) => void
): Mounted {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const mounted: Mounted = { root: root, push: function () {}, probes: { count: 0 } }
  let push: (state: FlowState) => void = function () {}
  const flow: Flow = {
    analyze: function () { return Promise.resolve() },
    restore: function () { return Promise.resolve(false) },
    clearLedger: function () { return Promise.resolve() },
    discardFailed: function () { return function () {} },
    retryQuery: function () { return Promise.resolve() },
    cancel: function () { return Promise.resolve() },
    resolve: function (id, action) {
      if (onResolve) onResolve(id, action, function (state) { push(state) })
      return Promise.resolve()
    },
    reveal: function () { return Promise.resolve() }
  }
  const inquiries = {
    canInquire: function () { return Promise.resolve(true) },
    inquiryAvailability: function () {
      mounted.probes.count++
      return availability()
    },
    inquire: function () { return Promise.reject(new Error('no')) as Promise<InquiryReply> }
  }
  mountApp(root, {
    createFlow: function (onState) { push = onState; return flow },
    hub: function () { throw new Error('no preferences') },
    inquiries: inquiries,
    prefs: createLocalPreferences({ get: function () { return undefined }, set: function () {} }),
    documentTitle: function () { return undefined },
    watchSelection: function () {}
  })
  mounted.push = function (state) { push(state) }
  return mounted
}

beforeEach(function () {
  ;(window as unknown as { requestAnimationFrame: unknown }).requestAnimationFrame = function () { return 0 }
})

afterEach(function () {
  document.body.innerHTML = ''
})

describe('the inquiry entry on a card', () => {
  it('leaves exactly one row per card across render and repeated availability answers', async function () {
    let available = true
    const h = mountPane(function () { return Promise.resolve({ available: available, progress: false }) })
    await settle()
    h.push(review(item('a'), item('b')))
    await settle()
    expect(h.root.querySelectorAll('[data-suggestion-id="a"] .card-inquire .btn').length).toBe(1)
    expect(h.root.querySelectorAll('[data-suggestion-id="b"] .card-inquire .btn').length).toBe(1)

    h.push(review(item('a'), item('b')))
    await settle()
    expect(h.root.querySelectorAll('.card-inquire .btn').length).toBe(2)

    available = false
    h.push(review(item('a'), item('b')))
    await settle()
    expect(h.root.querySelectorAll('.card-inquire').length).toBe(0)

    available = true
    h.push(review(item('a'), item('b')))
    await settle()
    expect(h.root.querySelectorAll('.card-inquire .btn').length).toBe(2)
  })

  it('adds one row when availability arrives after the card is drawn', async function () {
    let available = false
    const h = mountPane(function () { return Promise.resolve({ available: available, progress: false }) })
    await settle()
    h.push(review(item('a')))
    await settle()
    expect(h.root.querySelectorAll('.card-inquire').length).toBe(0)

    available = true
    h.push(review(item('a')))
    await settle()
    expect(h.root.querySelectorAll('[data-suggestion-id="a"] .card-inquire .btn').length).toBe(1)

    h.push(review(item('a')))
    await settle()
    expect(h.root.querySelectorAll('[data-suggestion-id="a"] .card-inquire .btn').length).toBe(1)
  })

  it('keeps the existing row and its focus when the answer arrives again', async function () {
    let calls = 0
    let answer: ((value: InquiryAvailability) => void) | undefined
    const h = mountPane(function () {
      calls++
      if (calls === 1) return Promise.resolve({ available: true, progress: false })
      return new Promise<InquiryAvailability>(function (resolve) { answer = resolve })
    })
    await settle()
    h.push(review(item('a')))
    const row = h.root.querySelector('[data-suggestion-id="a"] .card-inquire') as HTMLElement
    const button = row.querySelector('.btn') as HTMLButtonElement
    button.focus()
    expect(document.activeElement).toBe(button)
    answer!({ available: true, progress: false })
    await settle()
    expect(h.root.querySelectorAll('[data-suggestion-id="a"] .card-inquire .btn').length).toBe(1)
    expect(h.root.querySelector('[data-suggestion-id="a"] .card-inquire')).toBe(row)
    expect(h.root.querySelector('[data-suggestion-id="a"] .card-inquire .btn')).toBe(button)
    expect(document.activeElement).toBe(button)
  })

  it('asks the Hub once per review while two cards are resolved', async function () {
    const items = [item('a'), item('b')]
    const publish = function (push: (state: FlowState) => void): void {
      push({
        phase: 'done',
        items: items.map(function (current) {
          return { suggestion: current.suggestion, status: current.status, tag: current.tag }
        })
      })
    }
    const h = mountPane(
      function () { return Promise.resolve({ available: true, progress: false }) },
      function (id, action, push) {
        for (let index = 0; index < items.length; index++) {
          const current = items[index] as Item
          if (current.suggestion.id === id) current.status = action === 'accept' ? 'accepted' : 'rejected'
        }
        publish(push)
      }
    )
    await settle()
    publish(h.push)
    await settle()
    const afterShow = h.probes.count
    expect(afterShow).toBe(2)

    ;(h.root.querySelector('[data-suggestion-id="a"] .btn-primary') as HTMLButtonElement).click()
    await settle()
    const actions = h.root.querySelectorAll('[data-suggestion-id="b"] .card-actions .btn')
    ;(actions[1] as HTMLButtonElement).click()
    await settle()
    expect(h.probes.count).toBe(afterShow)
  })

  it('sends and polls nothing while a new availability check is pending, keeps the draft and the entries, and lets the open panel ask again when allowed', async function () {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const asked: InquiryRequest[] = []
    let progressCalls = 0
    let pending = false
    let answer: ((value: InquiryAvailability) => void) | undefined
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
      canInquire: function () { return Promise.resolve(true) },
      inquiryAvailability: function () {
        if (pending) {
          return new Promise<InquiryAvailability>(function (resolve) { answer = resolve })
        }
        return Promise.resolve({ available: true, progress: true })
      },
      inquiryProgress: function () {
        progressCalls++
        return Promise.resolve([])
      },
      inquire: function (body: InquiryRequest) {
        asked.push(body)
        return Promise.resolve({ threadId: 't1', answer: 'Sí.', webSuggested: true } as InquiryReply)
      }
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
    push(review(item('a'), item('b')))
    await settle()
    expect(root.querySelectorAll('.card-inquire .btn').length).toBe(2)

    pending = true
    push(review(item('a'), item('b')))
    expect(root.querySelectorAll('.card-inquire .btn').length).toBe(2)
    answer!({ available: true, progress: true })
    await settle()
    expect(root.querySelectorAll('.card-inquire .btn').length).toBe(2)
    pending = false

    ;(root.querySelector('[data-suggestion-id="a"] .card-inquire .btn') as HTMLButtonElement).click()
    const box = root.querySelector('.inquiry textarea') as HTMLTextAreaElement
    box.value = 'Why?'
    box.dispatchEvent(new Event('input'))
    ;(root.querySelector('.inquiry-composer .btn-primary') as HTMLButtonElement).click()
    await settle()
    expect(asked.length).toBe(1)
    expect(root.querySelector('.inquiry-permission')).not.toBeNull()
    box.value = 'Draft'
    box.dispatchEvent(new Event('input'))
    const send = root.querySelector('.inquiry-composer .btn-primary') as HTMLButtonElement
    const permission = root.querySelectorAll('.inquiry-permission .btn')
    expect(send.disabled).toBe(false)
    expect((permission[0] as HTMLButtonElement).disabled).toBe(false)

    pending = true
    answer = undefined
    push(review(item('a'), item('b')))
    expect(answer).toBeDefined()
    expect(send.disabled).toBe(true)
    expect((permission[0] as HTMLButtonElement).disabled).toBe(true)
    expect((permission[1] as HTMLButtonElement).disabled).toBe(true)
    send.click()
    ;(permission[0] as HTMLButtonElement).click()
    expect(asked.length).toBe(1)
    expect(progressCalls).toBe(0)
    expect(box.value).toBe('Draft')
    expect(root.querySelector('.inquiry')).not.toBeNull()

    pending = false
    answer!({ available: true, progress: true })
    await settle()
    expect(root.querySelector('.inquiry')).not.toBeNull()
    expect(send.disabled).toBe(false)
    const enabled = root.querySelectorAll('.inquiry-permission .btn')
    expect((enabled[0] as HTMLButtonElement).disabled).toBe(false)
    expect((enabled[1] as HTMLButtonElement).disabled).toBe(false)
    send.click()
    await settle()
    expect(asked.length).toBe(2)
    expect(asked[1]).toMatchObject({ threadId: 't1', question: 'Draft' })
  })
})
