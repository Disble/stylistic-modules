import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { InquiryReply } from '@stylistic/hub-client'
import type { Flow, FlowState } from '../../flow/flow.types'
import type { Item } from '../../domain/item/item.types'
import { createLocalPreferences } from '../../domain/preferences/preferences'
import { mountApp } from '../app/app'

/** Builds a synthetic card. */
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

beforeEach(function () {
  ;(window as unknown as { requestAnimationFrame: unknown }).requestAnimationFrame = function () { return 0 }
})

afterEach(function () {
  document.body.innerHTML = ''
})

describe('the focus after a waiting step disappears', () => {
  it('sends the focus to the retry button when a focused waiting step disappears on failure, never stealing it elsewhere', async function () {
    vi.useFakeTimers()
    try {
      const root = document.createElement('div')
      document.body.appendChild(root)
      let push: (state: FlowState) => void = function () {}
      let fail: ((error: unknown) => void) | undefined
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
        inquiryAvailability: function () { return Promise.resolve({ available: true, progress: true }) },
        inquiryProgress: function () {
          return Promise.resolve([{ kind: 'search_rae', state: 'ok', durationMs: 500, query: 'uno' }])
        },
        inquire: function () {
          return new Promise<InquiryReply>(function (_resolve, reject) { fail = reject })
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
      await vi.advanceTimersByTimeAsync(0)
      push(review(item('a')))
      await vi.advanceTimersByTimeAsync(0)
      const find = function <T extends HTMLElement>(selector: string): T {
        const node = root.querySelector(selector)
        if (!node) throw new Error('nothing matches ' + selector)
        return node as T
      }
      find<HTMLButtonElement>('[data-suggestion-id="a"] .card-inquire .btn').click()
      const box = find<HTMLTextAreaElement>('.inquiry textarea')
      box.value = 'Why?'
      box.dispatchEvent(new Event('input'))
      find<HTMLButtonElement>('.inquiry-composer .btn-primary').click()
      await vi.advanceTimersByTimeAsync(500)
      box.value = 'Next draft'
      box.dispatchEvent(new Event('input'))
      const step = find<HTMLButtonElement>('.inquiry-steps .step-line')
      step.focus()
      expect(document.activeElement).toBe(step)
      fail!(new Error('offline'))
      await vi.advanceTimersByTimeAsync(0)
      const retry = find<HTMLButtonElement>('.notice [data-notice-action="retry"]')
      expect(document.activeElement).toBe(retry)
      expect(box.value).toBe('Next draft')
      expect(find('.notice .notice-title').textContent).toBe('Se cortó la conexión')

      retry.click()
      await vi.advanceTimersByTimeAsync(500)
      const toggle = find<HTMLButtonElement>('.inquiry-toggle')
      toggle.focus()
      fail!(new Error('offline'))
      await vi.advanceTimersByTimeAsync(0)
      expect(document.activeElement).toBe(toggle)
      expect(find('.notice .notice-title').textContent).toBe('Se cortó la conexión')
    } finally {
      vi.useRealTimers()
    }
  })
})
