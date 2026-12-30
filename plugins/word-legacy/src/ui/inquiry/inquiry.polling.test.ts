import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InquirySession } from '@stylistic/core'
import type { AskInquiry, InquiryReply, InquiryStep } from '@stylistic/core'
import type { Item } from '../../domain/item/item.types'
import { createInquiryPanel } from './inquiry'

/** A synthetic pending card. */
function item(): Item {
  return {
    suggestion: {
      id: 'a', context: 'The a ship.', anchor: 'a', justification: 'Why a', category: 'Style', severity: 'high',
      type: 'track-change', suggestedText: 'new a'
    },
    status: 'marked',
    tag: 'stylistic:track-change:a'
  }
}

/** The element the selector finds. */
function one<T extends HTMLElement>(root: HTMLElement, selector: string): T {
  const node = root.querySelector(selector)
  if (!node) throw new Error('nothing matches ' + selector)
  return node as T
}

/** One mounted panel with a hand-driven question and progress list. */
interface Mounted {
  panel: HTMLElement
  box: HTMLTextAreaElement
  send: HTMLButtonElement
  setSteps(steps: InquiryStep[]): void
  answer(reply: InquiryReply): Promise<void>
  fail(error: unknown): Promise<void>
  asked(): number
}

/** Mounts the inquiry panel over a session whose progress list the test changes. */
function mount(initial: InquiryStep[] = []): Mounted {
  const card = item()
  let steps = initial.slice()
  let resolve: (reply: InquiryReply) => void = function () {}
  let reject: (error: unknown) => void = function () {}
  let count = 0
  const ask: AskInquiry = function () {
    count++
    return new Promise<InquiryReply>(function (ok, bad) { resolve = ok; reject = bad })
  }
  const session = new InquirySession(card.suggestion, { before: 'The ', after: ' ship.' }, ask, undefined, {
    progress: true,
    progressOf: function () { return Promise.resolve(steps.slice()) },
    later: function (run, ms) {
      const timer = setTimeout(run, ms)
      return function () { clearTimeout(timer) }
    },
    now: function () { return Date.now() }
  })
  const panel = createInquiryPanel({ item: card, session: session, onBack: function () {}, onLayout: function () {} })
  document.body.appendChild(panel.node)
  panel.shown()
  const box = one<HTMLTextAreaElement>(panel.node, 'textarea')
  const send = one<HTMLButtonElement>(panel.node, '.inquiry-composer .btn-primary')
  return {
    panel: panel.node,
    box: box,
    send: send,
    setSteps: function (next) { steps = next.slice() },
    answer: function (reply) {
      resolve(reply)
      return Promise.resolve().then(function () { return Promise.resolve() })
    },
    fail: function (error) {
      reject(error)
      return Promise.resolve().then(function () { return Promise.resolve() })
    },
    asked: function () { return count }
  }
}

/** Types a question and sends it with the button. */
function sendQuestion(m: Mounted, text: string): void {
  m.box.value = text
  m.box.dispatchEvent(new Event('input'))
  m.send.focus()
  m.send.click()
}

beforeEach(function () {
  vi.useFakeTimers()
})

afterEach(function () {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('the waiting steps', () => {
  it('adds a new step and updates the changed one without rebuilding finished steps, focus or open details', function () {
    const first: InquiryStep[] = [
      { kind: 'read_card', state: 'ok', durationMs: 500 },
      { kind: 'search_rae', state: 'running', durationMs: 100, query: 'uno' }
    ]
    const m = mount(first)
    sendQuestion(m, 'Why?')
    return vi.advanceTimersByTimeAsync(500).then(function () {
      const finished = one<HTMLButtonElement>(m.panel, '.inquiry-steps button.step-line')
      const detail = one(m.panel, '.inquiry-steps .step-detail')
      finished.focus()
      finished.click()
      expect(finished.getAttribute('aria-expanded')).toBe('true')
      expect(detail.hidden).toBe(false)
      m.setSteps([
        { kind: 'read_card', state: 'ok', durationMs: 500 },
        { kind: 'search_rae', state: 'ok', durationMs: 1400, query: 'uno', result: '2 resultados' },
        { kind: 'search_web', state: 'running', durationMs: 200, query: 'dos' }
      ])
      return vi.advanceTimersByTimeAsync(500)
    }).then(function () {
      const finished = one<HTMLButtonElement>(m.panel, '.inquiry-steps button.step-line')
      const detail = one(m.panel, '.inquiry-steps .step-detail')
      expect(finished.getAttribute('aria-expanded')).toBe('true')
      expect(detail.hidden).toBe(false)
      expect(document.activeElement).toBe(finished)
      expect(m.panel.querySelectorAll('.inquiry-steps .step-line').length).toBe(3)
      expect(one(m.panel, '.step-line.live .live-label').textContent).toBe('Buscando «dos» en la web…')
      expect(finished.textContent).toContain('Leyó la corrección')
      expect(m.asked()).toBe(1)
    })
  })

  it('keeps text selection in the box through a poll while repeating the last question', function () {
    const m = mount()
    sendQuestion(m, 'Why?')
    return m.answer({
      threadId: 't1',
      answer: 'Answer.',
      steps: [],
      webSuggested: true
    }).then(function () {
      m.box.value = ' Keep me '
      m.box.dispatchEvent(new Event('input'))
      m.box.focus()
      m.box.setSelectionRange(2, 5, 'backward')
      one<HTMLButtonElement>(m.panel, '.inquiry-permission-allow').click()
      expect(m.box.readOnly).toBe(true)
      return vi.advanceTimersByTimeAsync(500)
    }).then(function () {
      expect(m.box.value).toBe(' Keep me ')
      expect([m.box.selectionStart, m.box.selectionEnd, m.box.selectionDirection]).toEqual([2, 5, 'backward'])
      expect(document.activeElement).toBe(m.box)
    })
  })

  it('keeps focus on an existing control and sends a removed pending focus to the summary, never to body', function () {
    const steps: InquiryStep[] = [
      { kind: 'read_card', state: 'ok', durationMs: 500 },
      { kind: 'search_rae', state: 'running', durationMs: 100, query: 'uno' }
    ]
    const m = mount(steps)
    sendQuestion(m, 'Why?')
    return vi.advanceTimersByTimeAsync(500).then(function () {
      const finished = one<HTMLButtonElement>(m.panel, '.inquiry-steps button.step-line')
      finished.focus()
      return m.answer({
        threadId: 't1',
        answer: 'Because.',
        sources: [{ number: 1, title: 'Alpha', url: 'https://example.org/a', kind: 'specialist' }],
        steps: [
          { kind: 'read_card', state: 'ok', durationMs: 500 },
          { kind: 'search_rae', state: 'ok', durationMs: 1400, query: 'uno' }
        ],
        elapsedMs: 1900
      })
    }).then(function () {
      const summary = one<HTMLButtonElement>(m.panel, '.inquiry-activity .summary')
      expect(document.activeElement).toBe(summary)
      expect(document.activeElement).not.toBe(document.body)
    })
  })

  it('leaves focus where it is when the answer ends while the control still exists', function () {
    const m = mount([{ kind: 'read_card', state: 'running', durationMs: 100 }])
    sendQuestion(m, 'Why?')
    expect(document.activeElement).toBe(m.box)
    return m.answer({ threadId: 't1', answer: 'Because.', steps: [{ kind: 'read_card', state: 'ok', durationMs: 200 }] }).then(function () {
      expect(document.activeElement).toBe(m.box)
    })
  })
})

describe('the focus after sending', () => {
  it('goes to the question field, stays there while waiting and after an error, and never steals it once moved', function () {
    const m = mount([{ kind: 'read_card', state: 'running', durationMs: 100 }])
    sendQuestion(m, 'Why?')
    expect(document.activeElement).toBe(m.box)
    expect(m.box.readOnly).toBe(true)
    return vi.advanceTimersByTimeAsync(500).then(function () {
      expect(document.activeElement).toBe(m.box)
      const toggle = one<HTMLButtonElement>(m.panel, '.inquiry-toggle')
      toggle.focus()
      expect(document.activeElement).toBe(toggle)
      return m.fail(new Error('offline'))
    }).then(function () {
      expect(document.activeElement).toBe(one(m.panel, '.inquiry-toggle'))
      m.box.focus()
      sendQuestion(m, 'Why again?')
      expect(document.activeElement).toBe(m.box)
      return m.fail(new Error('offline'))
    }).then(function () {
      expect(document.activeElement).toBe(m.box)
    })
  })
})

describe('the live status', () => {
  it('silences the log and ticks, and announces each step, the end, an error and the web permission once', function () {
    const m = mount([{ kind: 'read_card', state: 'running', durationMs: 100 }])
    const log = one(m.panel, '.consult-body')
    expect(log.getAttribute('role')).toBe('log')
    expect(log.getAttribute('aria-live')).toBe('off')
    const status = one(m.panel, '.inquiry-status')
    expect(status.getAttribute('role')).toBe('status')
    expect(status.getAttribute('aria-live')).toBe('polite')
    sendQuestion(m, 'Why?')
    return vi.advanceTimersByTimeAsync(500).then(function () {
      expect(one(m.panel, '.step-line.live .elapsed').getAttribute('aria-hidden')).toBe('true')
      expect(status.textContent).toBe('Leyendo la corrección…')
      const announced = status.textContent
      return vi.advanceTimersByTimeAsync(100).then(function () {
        expect(status.textContent).toBe(announced)
        m.setSteps([
          { kind: 'read_card', state: 'ok', durationMs: 500 },
          { kind: 'search_rae', state: 'running', durationMs: 100, query: 'uno' }
        ])
        return vi.advanceTimersByTimeAsync(500)
      })
    }).then(function () {
      expect(status.textContent).toBe('Buscando «uno» en la RAE…')
      const announced = status.textContent
      m.setSteps([
        { kind: 'read_card', state: 'ok', durationMs: 500 },
        { kind: 'search_rae', state: 'running', durationMs: 200, query: 'uno' }
      ])
      return vi.advanceTimersByTimeAsync(500).then(function () {
        expect(status.textContent).toBe(announced)
        return m.answer({
          threadId: 't1',
          answer: 'Because.',
          steps: [
            { kind: 'read_card', state: 'ok', durationMs: 500 },
            { kind: 'search_rae', state: 'ok', durationMs: 1400, query: 'uno' }
          ],
          elapsedMs: 1900
        })
      })
    }).then(function () {
      expect(status.textContent).toContain('Respuesta lista')
      const announced = status.textContent
      m.box.value = 'Next'
      m.box.dispatchEvent(new Event('input'))
      expect(status.textContent).toBe(announced)
      sendQuestion(m, 'Next?')
      return m.fail(new Error('offline'))
    }).then(function () {
      expect(status.textContent).toBe('No se pudo obtener la respuesta. Puedes volver a intentarlo.')
      const announced = status.textContent
      m.box.value = 'Next again'
      m.box.dispatchEvent(new Event('input'))
      expect(status.textContent).toBe(announced)
      sendQuestion(m, 'Next again?')
      return m.answer({ threadId: 't1', answer: 'Again.', steps: [], webSuggested: true })
    }).then(function () {
      expect(status.textContent).toBe('¿Quieres que busque en la web?')
      const announced = status.textContent
      m.box.value = 'Draft'
      m.box.dispatchEvent(new Event('input'))
      expect(status.textContent).toBe(announced)
    })
  })
})
