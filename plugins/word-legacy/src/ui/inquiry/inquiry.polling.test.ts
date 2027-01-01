import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InquirySession } from '@stylistic/core'
import type { AskInquiry, InquiryModel, InquiryReply, InquiryStep } from '@stylistic/core'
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
  setPartial(text: string): void
  answer(reply: InquiryReply): Promise<void>
  fail(error: unknown): Promise<void>
  asked(): number
  stopCalls: string[]
}

/** Options for one mounted panel. */
interface MountOptions {
  models?: readonly InquiryModel[]
  defaultModel?: string
  stopOf?: (progressId: string) => Promise<void>
}

/** Mounts the inquiry panel over a session whose progress list the test changes. */
function mount(initial: InquiryStep[] = [], options: MountOptions = {}): Mounted {
  const card = item()
  let steps = initial.slice()
  let partial = ''
  let resolve: (reply: InquiryReply) => void = function () {}
  let reject: (error: unknown) => void = function () {}
  let count = 0
  const stopCalls: string[] = []
  const stop = options.stopOf
  const ask: AskInquiry = function () {
    count++
    return new Promise<InquiryReply>(function (ok, bad) { resolve = ok; reject = bad })
  }
  const settings = {
    progress: true,
    progressOf: function () { return Promise.resolve({ steps: steps.slice(), partial: partial }) },
    ...(stop ? { stopOf: function (id: string) { stopCalls.push(id); return stop(id) } } : {}),
    ...(options.models ? { models: options.models, defaultModel: options.defaultModel } : {}),
    later: function (run: () => void, ms: number) {
      const timer = setTimeout(run, ms)
      return function () { clearTimeout(timer) }
    },
    now: function () { return Date.now() }
  }
  const session = new InquirySession(card.suggestion, { before: 'The ', after: ' ship.' }, ask, undefined, settings)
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
    setPartial: function (next) { partial = next },
    answer: function (reply) {
      resolve(reply)
      return Promise.resolve().then(function () { return Promise.resolve() })
    },
    fail: function (error) {
      reject(error)
      return Promise.resolve().then(function () { return Promise.resolve() })
    },
    asked: function () { return count },
    stopCalls: stopCalls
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
      expect(m.box.readOnly).toBe(false)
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
  it('goes to the question field, keeps it writable and focused while waiting, and never steals focus elsewhere', function () {
    const m = mount([{ kind: 'read_card', state: 'running', durationMs: 100 }])
    sendQuestion(m, 'Why?')
    expect(document.activeElement).toBe(m.box)
    expect(m.box.readOnly).toBe(false)
    expect(m.box.value).toBe('')
    expect(one(m.panel, '[aria-label="Detener respuesta"]').getAttribute('title')).toBe('Detener respuesta')
    m.box.value = 'Next draft'
    m.box.dispatchEvent(new Event('input'))
    const before = m.asked()
    m.box.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 13, bubbles: true, cancelable: true }))
    expect(m.asked()).toBe(before)
    expect(m.box.value).toBe('Next draft')
    return vi.advanceTimersByTimeAsync(500).then(function () {
      expect(document.activeElement).toBe(m.box)
      const toggle = one<HTMLButtonElement>(m.panel, '.inquiry-toggle')
      toggle.focus()
      expect(document.activeElement).toBe(toggle)
      return m.fail(new Error('offline'))
    }).then(function () {
      expect(document.activeElement).toBe(one(m.panel, '.inquiry-toggle'))
      expect(m.box.value).toBe('Next draft')
      expect(m.box.readOnly).toBe(false)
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
      return m.fail({ status: 500 })
    }).then(function () {
      expect(status.textContent).toBe('No se pudo obtener la respuesta. Puedes reintentar.')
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

describe('continuity of a waiting question', () => {
  it('stops at once with the neutral notice, keeps the next draft and focuses the question field', async function () {
    const m = mount([], {
      models: [{ id: 'a/uno', name: 'Uno', provider: 'A' }],
      defaultModel: 'a/uno',
      stopOf: function () { return Promise.reject(new Error('stop ignored')) }
    })
    sendQuestion(m, 'Why?')
    m.box.value = 'Next draft'
    m.box.dispatchEvent(new Event('input'))
    const stop = one<HTMLButtonElement>(m.panel, '[aria-label="Detener respuesta"]')
    expect(stop.getAttribute('title')).toBe('Detener respuesta')
    expect(stop.className).toContain('btn-icon')
    expect(stop.className).not.toContain('btn-primary')
    expect(m.panel.querySelector('.inquiry-composer .btn-primary')).toBeNull()
    stop.focus()
    stop.click()
    await Promise.resolve()
    expect(m.stopCalls).toEqual([expect.stringMatching(/^[A-Za-z0-9-]{16,64}$/)])
    expect(one(m.panel, '.notice.stopped .notice-title').textContent).toBe('Detuviste la respuesta')
    expect(one<HTMLButtonElement>(m.panel, '.notice [data-notice-action="retry"]')).toBeDefined()
    expect(document.activeElement).toBe(m.box)
    expect(m.box.value).toBe('Next draft')
    expect(m.box.readOnly).toBe(false)
    expect(one(m.panel, '.inquiry-mine').textContent).toBe('Tú: Why?')
    await m.answer({ threadId: 't1', answer: 'Late answer' })
    expect(m.panel.querySelector('.answer .cited')).toBeNull()
    expect(m.panel.querySelectorAll('.inquiry-attempt').length).toBe(1)
  })

  it('shows the partial text as plain text and follows it only when the reader is at the end', async function () {
    const m = mount([{ kind: 'write_answer', state: 'running', durationMs: 300 }])
    sendQuestion(m, 'Why?')
    await vi.advanceTimersByTimeAsync(500)
    const log = one<HTMLElement>(m.panel, '.inquiry-log')
    Object.defineProperty(log, 'clientHeight', { configurable: true, get: function () { return 100 } })
    Object.defineProperty(log, 'scrollHeight', {
      configurable: true,
      get: function () {
        const partial = m.panel.querySelector('.partial')
        return 120 + (partial && partial.textContent ? partial.textContent.length : 0) * 8
      }
    })
    log.scrollTop = 20
    m.setPartial('Texto **en** curso [1] con cita.')
    await vi.advanceTimersByTimeAsync(500)
    const partial = one(m.panel, '.partial')
    expect(partial.textContent).toBe('Texto en curso con cita.')
    expect(partial.querySelector('strong')).toBeNull()
    expect(partial.querySelector('.cite')).toBeNull()
    expect(log.scrollTop).toBe(log.scrollHeight)
    log.scrollTop = 50
    m.setPartial('Otro **texto** más [2] largo y con más palabras para dar un salto grande.')
    await vi.advanceTimersByTimeAsync(500)
    expect(one(m.panel, '.partial').textContent).toBe('Otro texto más largo y con más palabras para dar un salto grande.')
    expect(log.scrollTop).toBe(50)
    const stop = one<HTMLButtonElement>(m.panel, '[aria-label="Detener respuesta"]')
    stop.focus()
    stop.click()
    expect(log.scrollTop).toBeGreaterThanOrEqual(log.scrollHeight - log.clientHeight)
  })

  it('keeps an interrupted attempt under its question with the cut step, partial mark and notice', async function () {
    const m = mount([{ kind: 'write_answer', state: 'running', durationMs: 300 }])
    sendQuestion(m, 'Why?')
    await vi.advanceTimersByTimeAsync(500)
    m.setPartial('Texto parcial')
    await vi.advanceTimersByTimeAsync(500)
    const stop = one<HTMLButtonElement>(m.panel, '[aria-label="Detener respuesta"]')
    stop.focus()
    stop.click()
    vi.advanceTimersByTime(0)
    expect(one(m.panel, '.inquiry-attempt .partial-mark').textContent).toBe('Respuesta incompleta')
    expect(one(m.panel, '.inquiry-attempt .partial-text').textContent).toBe('Texto parcial')
    expect(one(m.panel, '.inquiry-attempt .inquiry-summary .summary-label').textContent).toBe('Sin terminar · 0,3 s')
    expect(one(m.panel, '.inquiry-attempt .inquiry-summary').getAttribute('aria-expanded')).toBe('false')
    const summary = one<HTMLButtonElement>(m.panel, '.inquiry-attempt .inquiry-summary')
    summary.click()
    expect(summary.getAttribute('aria-expanded')).toBe('true')
    expect(one(m.panel, '.inquiry-attempt .inquiry-cut-step').textContent).toBe('Escribiendo la respuesta · sin terminar')
    expect(one(m.panel, '.inquiry-attempt .notice.stopped .notice-title').textContent).toBe('Detuviste la respuesta')
    expect(m.panel.querySelector('.inquiry-error')).toBeNull()
    expect(m.panel.querySelectorAll('.inquiry-attempt .cite').length).toBe(0)
  })

  it('offers a temporary model and updates the quota notice and retry with the selected one', async function () {
    const models = [
      { id: 'a/uno', name: 'Uno', provider: 'Proveedor A' },
      { id: 'b/dos', name: 'Dos', provider: 'Proveedor B' }
    ]
    const m = mount([], { models: models, defaultModel: 'a/uno' })
    sendQuestion(m, 'Why?')
    await m.fail({ code: 'quota' })
    expect(one(m.panel, '.notice .notice-title').textContent).toBe('Cuota de Proveedor A agotada')
    expect(one(m.panel, '.notice .notice-help').textContent).toBe('Elige un modelo de otro proveedor para esta consulta o cambia el predeterminado en el Hub.')
    const buttons = m.panel.querySelectorAll<HTMLButtonElement>('.notice-actions .btn')
    expect(buttons.length).toBe(2)
    expect(buttons[0]?.textContent).toBe('Cambiar modelo')
    expect(buttons[0]?.className).toContain('btn-primary')
    expect(buttons[1]?.textContent).toBe('Reintentar')
    expect(buttons[1]?.className).not.toContain('btn-primary')
    expect(buttons[1]?.querySelectorAll('svg').length).toBe(1)
    const select = one<HTMLSelectElement>(m.panel, '.compose-row select')
    const showPicker = vi.fn()
    ;(select as HTMLSelectElement & { showPicker: () => void }).showPicker = showPicker
    buttons[0]?.click()
    expect(document.activeElement).toBe(select)
    expect(showPicker).toHaveBeenCalledTimes(1)
    select.value = 'b/dos'
    select.dispatchEvent(new Event('change'))
    expect(one<HTMLElement>(m.panel, '.scope').hidden).toBe(false)
    expect(m.panel.querySelector('.scope .small')?.textContent).toBe('Solo en esta consulta.')
    expect(m.panel.querySelector('.notice .notice-help')).toBeNull()
    const retry = m.panel.querySelectorAll<HTMLButtonElement>('.notice-actions .btn')
    expect(retry.length).toBe(1)
    expect(retry[0]?.textContent).toBe('Reintentar con Dos')
    expect(retry[0]?.className).toContain('btn-primary')
    expect(one(m.panel, '.inquiry-status').textContent).toBe('Reintentar usará Dos.')
    m.box.value = 'Next draft'
    m.box.dispatchEvent(new Event('input'))
    retry[0]?.click()
    expect(m.asked()).toBe(2)
    expect(m.panel.querySelector('.notice')).toBeNull()
    expect(m.box.value).toBe('Next draft')
  })

  it('retains the earlier partial text when a retry writes nothing and labels the attempt as a retry without an answer', async function () {
    const m = mount([], {})
    sendQuestion(m, 'First?')
    await m.answer({ threadId: 't1', answer: 'First answer' })
    sendQuestion(m, 'Second?')
    await vi.advanceTimersByTimeAsync(500)
    m.setPartial('Algo escrito')
    await vi.advanceTimersByTimeAsync(500)
    await m.fail({ code: 'connection' })
    expect(one(m.panel, '.inquiry-attempt .partial-text').textContent).toBe('Algo escrito')
    const retry = one<HTMLButtonElement>(m.panel, '.notice [data-notice-action="retry"]')
    retry.click()
    await m.fail({ code: 'connection' })
    expect(one(m.panel, '.inquiry-attempt .partial-text').textContent).toBe('Algo escrito')
    expect(one(m.panel, '.inquiry-attempt .inquiry-summary-plain .summary-label').textContent).toBe('Reintento sin respuesta')
    expect(m.panel.querySelector('.notice .notice-title')?.textContent).toBe('Se cortó la conexión')
  })
})
