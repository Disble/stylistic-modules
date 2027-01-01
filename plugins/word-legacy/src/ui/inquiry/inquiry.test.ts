import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { InquiryReply, InquiryRequest } from '@stylistic/hub-client'
import type { Flow, FlowState } from '../../flow/flow.types'
import type { Item } from '../../domain/item/item.types'
import { createLocalPreferences } from '../../domain/preferences/preferences'
import { mountApp } from '../app/app'
import { stopAllInquiries } from '../inquiryActions/inquiryActions'

/** Builds a synthetic card. */
function item(id: string, status: Item['status'] = 'marked', suggestion: Partial<Item['suggestion']> = {}): Item {
  return {
    suggestion: {
      id: id, context: 'The ' + id + ' ship.', anchor: id, justification: 'Why ' + id, category: 'Style', severity: 'high',
      type: 'track-change', suggestedText: 'new ' + id, ...suggestion
    },
    status: status,
    tag: 'stylistic:track-change:' + id
  }
}

/** A finished review with the cards given. */
function review(...items: Item[]): FlowState { return { phase: 'done', items: items } }

/** One question the fake hub received, answered by hand. */
interface Asked {
  body: InquiryRequest
  answer(reply: InquiryReply): Promise<void>
  fail(error: unknown): Promise<void>
}

/** The mounted pane and what it recorded. */
interface Harness {
  root: HTMLElement
  push(state: FlowState): void
  select(text: string): void
  calls: string[]
  asked: Asked[]
  probes: { count: number }
  /** While set, Word does not confirm a resolution until it settles. */
  wordBusy?: Promise<void>
}

/** Lets the pending promises finish. */
function settle(): Promise<void> { return new Promise<void>(function (resolve) { setTimeout(resolve, 0) }) }

/** Mounts the real pane over a fake flow and a fake inquiry transport; resolves once it is ready. */
function mount(available: boolean | Promise<boolean> = true): Promise<Harness> {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const h: Harness = { root: root, push: function () {}, select: function () {}, calls: [], asked: [], probes: { count: 0 } }
  /** A flow method that only records its name. */
  function recorded(name: string): () => Promise<void> {
    return function () { h.calls.push(name); return Promise.resolve() }
  }
  const flow: Flow = {
    analyze: recorded('analyze'),
    restore: function () { return Promise.resolve(false) },
    clearLedger: recorded('clear'),
    discardFailed: function () { h.calls.push('discard'); return function () {} },
    retryQuery: recorded('retry'),
    cancel: recorded('cancel'),
    resolve: function (id, action) { return recorded('resolve ' + id + ' ' + action)().then(function () { return h.wordBusy }) },
    reveal: recorded('reveal')
  }
  mountApp(root, {
    createFlow: function (onState) { h.push = onState; return flow },
    hub: function () { throw new Error('no preferences here') },
    inquiries: {
      canInquire: function () { h.probes.count++; return Promise.resolve(available) },
      inquire: function (body) {
        return new Promise<InquiryReply>(function (resolve, reject) {
          h.asked.push({
            body: body,
            answer: function (reply) { resolve(reply); return settle() },
            fail: function (error) { reject(error); return settle() }
          })
        })
      }
    },
    prefs: createLocalPreferences({ get: function () { return undefined }, set: function () {} }),
    documentTitle: function () { return undefined },
    watchSelection: function (callback) { h.select = callback }
  })
  return settle().then(function () { return h })
}

/** The element the selector finds; fails the test when there is none. */
function one<T extends HTMLElement>(h: Harness, selector: string): T {
  const node = h.root.querySelector(selector); if (!node) throw new Error('nothing matches ' + selector)
  return node as T
}

/** The texts of the elements the selector finds. */
function texts(h: Harness, selector: string): string[] {
  const out: string[] = []; const nodes = h.root.querySelectorAll(selector)
  for (let i = 0; i < nodes.length; i++) out.push((nodes[i] as HTMLElement).textContent || '')
  return out
}

/** Clicks "Consultar" on a card. */
function open(h: Harness, id: string): void { one(h, '[data-suggestion-id="' + id + '"] .card-inquire .btn').click() }

/** The question box. */
function box(h: Harness): HTMLTextAreaElement { return one<HTMLTextAreaElement>(h, '.inquiry textarea') }

/** Types a question. */
function type(h: Harness, text: string): void {
  box(h).value = text; box(h).dispatchEvent(new Event('input'))
}

/** The "Enviar" button. */
function sendButton(h: Harness): HTMLButtonElement { return one<HTMLButtonElement>(h, '.inquiry-composer .btn-primary') }

/** Presses a key in the question box; returns whether the pane let the browser handle it. */
function press(h: Harness, keyCode: number, shiftKey = false): boolean { return box(h).dispatchEvent(new KeyboardEvent('keydown', { keyCode: keyCode, shiftKey: shiftKey, bubbles: true, cancelable: true })) }

beforeEach(function () { ;(window as unknown as { requestAnimationFrame: unknown }).requestAnimationFrame = function () { return 0 } })

afterEach(function () { stopAllInquiries(); document.body.innerHTML = '' })

describe('the entry on a card', () => {
  it('is not there when the hub is too old or the scope is missing, and the review stays as it was', () => {
    return mount(false).then(function (h) {
      h.push(review(item('a')))
      expect(h.root.textContent).not.toContain('Consultar')
      expect(texts(h, '.card .btn-label')).toEqual(['Aceptar', 'Rechazar'])
      expect(h.asked).toEqual([])
    })
  })

  it('is on the pending cards only, asking again for each shown or refreshed review', () => {
    return mount().then(function (h) {
      h.push(review(item('a'), item('b'), item('c', 'accepted'), item('d', 'rejected'), item('e', 'closed'), item('f', 'failed')))
      h.push(review(item('a'), item('b'), item('c', 'accepted'), item('d', 'rejected'), item('e', 'closed'), item('f', 'failed')))
      expect(texts(h, '.card-inquire .btn')).toEqual(['Consultar', 'Consultar'])
      expect(h.root.querySelector('[data-suggestion-id="a"] .card-inquire')).not.toBeNull()
      expect(h.root.querySelector('[data-suggestion-id="b"] .card-inquire')).not.toBeNull()
      expect(h.probes.count).toBe(3)
      one(h, '[data-suggestion-id="a"] .btn-primary').click()
      expect(h.root.querySelector('[data-suggestion-id="a"] .card-inquire')).toBeNull()
    })
  })

  it('is also on the pending cards Word tracks itself, which the pane cannot resolve', () => {
    return mount().then(function (h) {
      h.push({ phase: 'done', tracked: true, items: [item('a')] })
      expect(texts(h, '.card .btn-label')).toEqual(['Consultar'])
    })
  })

  it('shows up on a review already on screen when the check answers late', () => {
    let allow: (available: boolean) => void = function () {}
    const root = document.createElement('div')
    document.body.appendChild(root)
    let push: (state: FlowState) => void = function () {}
    mountApp(root, {
      createFlow: function (onState) { push = onState; return { restore: function () { return Promise.resolve(false) } } as unknown as Flow },
      hub: function () { throw new Error('no') },
      inquiries: {
        canInquire: function () { return new Promise<boolean>(function (resolve) { allow = resolve }) },
        inquire: function () { return Promise.reject(new Error('no')) }
      },
      prefs: createLocalPreferences({ get: function () { return undefined }, set: function () {} }),
      documentTitle: function () { return undefined },
      watchSelection: function () {}
    })
    return settle().then(function () {
      push(review(item('a')))
      expect(root.querySelector('.card-inquire')).toBeNull()
      allow(true)
      return settle()
    }).then(function () {
      expect(root.querySelectorAll('.card-inquire').length).toBe(1)
    })
  })

  it('shows up late without disturbing the feedback being typed, and only on the cards still pending', () => {
    let allow: (available: boolean) => void = function () {}
    return mount(new Promise<boolean>(function (resolve) { allow = resolve })).then(function (h) {
      h.wordBusy = new Promise<void>(function () {})
      h.push(review(item('a'), item('b'), item('c'), item('d', 'accepted'), item('f', 'failed')))
      one(h, '[data-suggestion-id="b"] .btn-primary').click()
      one(h, '[data-suggestion-id="a"] .btn-icon').click()
      const list = one(h, '.results')
      const typed = one<HTMLTextAreaElement>(h, '[data-suggestion-id="a"] textarea')
      typed.focus()
      typed.value = 'Too dry'
      typed.dispatchEvent(new Event('input'))
      typed.setSelectionRange(4, 7, 'backward')
      expect(h.root.querySelector('.card-inquire')).toBeNull()
      expect(h.root.textContent).not.toContain('Consultar')
      allow(true)
      return settle().then(function () {
        expect(document.activeElement === typed).toBe(true)
        expect(one(h, '[data-suggestion-id="a"] textarea')).toBe(typed)
        expect(one(h, '.results')).toBe(list)
        expect([typed.selectionStart, typed.selectionEnd, typed.selectionDirection]).toEqual([4, 7, 'backward'])
        typed.setRangeText('long')
        typed.dispatchEvent(new Event('input'))
        expect(h.root.querySelectorAll('.card-inquire').length).toBe(2)
        expect(h.root.querySelectorAll('[data-suggestion-id="a"] .card-inquire, [data-suggestion-id="c"] .card-inquire').length).toBe(2)
        open(h, 'a')
        expect(texts(h, '.inquiry-detail .diff-original')).toEqual(['a'])
        press(h, 27)
        expect(one<HTMLTextAreaElement>(h, '[data-suggestion-id="a"] textarea').value).toBe('Too long')
        expect(h.root.querySelectorAll('.card-inquire').length).toBe(2)
        expect(h.probes.count).toBe(1)
      })
    })
  })
})

describe('the panel', () => {
  it('takes the whole pane, with the card for reference and the question box focused, and sends nothing', () => {
    return mount().then(function (h) {
      h.push(review(item('a'), item('b')))
      open(h, 'a')
      expect(h.root.querySelector('.results')).toBeNull()
      expect(h.root.querySelector('.footer')).toBeNull()
      expect(texts(h, '.inquiry-title')).toEqual(['Consulta'])
      expect(one(h, '.inquiry-head .btn').getAttribute('aria-label')).toBe('Volver a la tarjeta')
      expect(texts(h, '.inquiry-toggle .inquiry-toggle-title')).toEqual(['Sobre esta tarjeta'])
      expect(one(h, '.inquiry-toggle .inquiry-toggle-title').hidden).toBe(false)
      expect(texts(h, '.inquiry-detail .badges .pill')).toEqual(['Style'])
      expect(texts(h, '.inquiry-detail .badges .severity')).toEqual(['alta'])
      expect(texts(h, '.inquiry-detail .inquiry-ref-label')).toEqual(['Original', 'Propuesta'])
      expect(texts(h, '.inquiry-detail .diff-original')).toEqual(['a'])
      expect(texts(h, '.inquiry-detail .diff-suggested')).toEqual(['new a'])
      expect(texts(h, '.inquiry-detail .card-justification')).toEqual(['Why a'])
      expect(texts(h, '.inquiry-composer label')).toEqual(['Pregunta sobre este cambio'])
      expect(one(h, '.inquiry-composer label').getAttribute('for')).toBe(box(h).id)
      expect(one(h, '.inquiry-composer label').className).toContain('sr-only')
      expect(box(h).getAttribute('placeholder')).toBe('Pregunta sobre este cambio')
      expect(document.activeElement).toBe(box(h))
      expect(sendButton(h).textContent).toBe('')
      expect(sendButton(h).getAttribute('aria-label')).toBe('Enviar pregunta')
      expect(sendButton(h).querySelectorAll('svg').length).toBe(1)
      expect(sendButton(h).disabled).toBe(true)
      expect(one(h, '.inquiry .log').textContent).toBe('')
      expect(h.root.querySelector('.inquiry-empty')).toBeNull()
      expect(h.root.textContent).not.toContain('Aún no se ha enviado nada')
      const row = one(h, '.inquiry-composer .compose-row')
      expect(one(h, '.inquiry-composer').lastElementChild).toBe(row)
      expect(h.asked).toEqual([])
      expect(h.calls).toEqual([])
    })
  })

  it('shows a comment without a proposal', () => {
    return mount().then(function (h) {
      h.push(review(item('a', 'marked', { type: 'comment-only', suggestedText: undefined })))
      open(h, 'a')
      expect(texts(h, '.inquiry-detail .inquiry-ref-label')).toEqual(['Original'])
      expect(texts(h, '.inquiry-detail .diff-original')).toEqual(['a'])
      expect(h.root.querySelector('.inquiry .diff-suggested')).toBeNull()
      expect(texts(h, '.inquiry-detail .card-justification')).toEqual(['Why a'])
      const toggle = one(h, '.inquiry-toggle')
      toggle.click()
      expect(texts(h, '.inquiry-short')).toEqual(['Sobre esta tarjeta. Original: a'])
      expect(toggle.textContent).not.toContain('Propuesta')
    })
  })

  it('says when an empty proposal deletes the text, open and folded', () => {
    return mount().then(function (h) {
      h.push(review(item('a', 'marked', { suggestedText: '' })))
      open(h, 'a')
      expect(texts(h, '.inquiry-detail .inquiry-ref-label')).toEqual(['Original', 'Propuesta'])
      expect(texts(h, '.inquiry-detail .diff-suggested')).toEqual(['Eliminar este texto'])
      const toggle = one(h, '.inquiry-toggle')
      toggle.click()
      expect(texts(h, '.inquiry-short')).toEqual(['Sobre esta tarjeta. Original: a. Propuesta: Eliminar este texto'])
      expect(one(h, '.inquiry-detail .diff-suggested')).toBeDefined()
    })
  })

  it('collapses the reference to a short line and opens it again', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      open(h, 'a')
      const toggle = one(h, '.inquiry-toggle')
      expect(toggle.getAttribute('aria-expanded')).toBe('true')
      expect(one(h, '.inquiry-short').hidden).toBe(true)
      expect(one(h, '.inquiry-toggle-title').hidden).toBe(false)
      toggle.click()
      expect(toggle.getAttribute('aria-expanded')).toBe('false')
      expect(one(h, '.inquiry-detail').hidden).toBe(true)
      expect(one(h, '.inquiry-short').hidden).toBe(false)
      expect(one(h, '.inquiry-toggle-title').hidden).toBe(true)
      expect(texts(h, '.inquiry-short')).toEqual(['Sobre esta tarjeta. Original: a. Propuesta: new a'])
      expect(toggle.textContent).toContain('Sobre esta tarjeta')
      expect(toggle.textContent).toContain('Original:')
      expect(toggle.textContent).toContain('Propuesta:')
      toggle.click()
      expect(one(h, '.inquiry-detail').hidden).toBe(false)
      expect(one(h, '.inquiry-toggle-title').hidden).toBe(false)
    })
  })

  it('gives the conversation the height the rest leaves, so the question box stays in reach', () => {
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 455 })
    return mount().then(function (h) {
      h.push(review(item('a')))
      open(h, 'a')
      // The inquiry body has no padding; everything else measures 0 in jsdom.
      expect(one(h, '.inquiry-log').style.height).toBe('455px')
    }).then(function () {
      delete (HTMLElement.prototype as unknown as { clientHeight?: number }).clientHeight
    })
  })

  it('returns to the untouched card with the button or Escape, and the focus goes back to its entry', () => {
    return mount().then(function (h) {
      h.push(review(item('a'), item('b')))
      open(h, 'b')
      one(h, '.inquiry-head .btn').click()
      expect(h.root.querySelector('.inquiry')).toBeNull()
      expect(document.activeElement).toBe(one(h, '[data-suggestion-id="b"] .card-inquire .btn'))
      open(h, 'a')
      type(h, 'Draft')
      expect(press(h, 27)).toBe(false)
      expect(h.root.querySelector('.inquiry')).toBeNull()
      expect(document.activeElement).toBe(one(h, '[data-suggestion-id="a"] .card-inquire .btn'))
      expect(texts(h, '.section-title')).toEqual(['Por revisar2'])
      expect(h.calls).toEqual([])
      expect(h.asked).toEqual([])
      one(h, '[data-suggestion-id="a"] .btn-primary').click()
      return settle().then(function () { expect(h.calls).toEqual(['resolve a accept']) })
    })
  })

  it('keeps the box, its text and the focus through the redraws of the pane behind it', () => {
    return mount().then(function (h) {
      const card = item('a')
      h.push(review(card))
      open(h, 'a')
      const typed = box(h)
      type(h, 'Half a quest')
      h.select('another selection')
      h.push(review(card, item('b')))
      expect(box(h)).toBe(typed)
      expect(typed.value).toBe('Half a quest')
      expect(document.activeElement).toBe(typed)
    })
  })

  it('leaves out a passing toast, which no redraw would take away', () => {
    return mount().then(function (h) {
      h.push(review(item('a'), item('f', 'failed')))
      one(h, '.section-head .btn').click()
      expect(h.root.querySelector('.toast')).not.toBeNull()
      open(h, 'a')
      expect(h.root.querySelector('.toast')).toBeNull()
    })
  })
})

describe('the conversation', () => {
  it('sends the card with the first question and only the thread with the next one', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () { open(h, 'a')
      type(h, '  Why? ')
      expect(sendButton(h).disabled).toBe(false)
      const send = sendButton(h)
      send.click()
      send.click()
      expect(h.asked.length).toBe(1)
      expect((h.asked[0] as Asked).body).toStrictEqual({ question: 'Why?', card: { id: 'a', type: 'track-change', category: 'Style', severity: 'high', context: 'The a ship.', anchor: 'a', suggestedText: 'new a', justification: 'Why a' }, surrounding: { before: 'The ', after: ' ship.' } })
      expect(texts(h, '.inquiry-mine')).toEqual(['Tú: Why?'])
      expect(texts(h, '.step-line.live .live-label')).toEqual(['Escribiendo la respuesta…'])
      expect(one(h, '.step-line.live .live-dot')).toBeDefined()
      expect(box(h).value).toBe('')
      expect(box(h).readOnly).toBe(false)
      expect(h.root.querySelector('[aria-label="Detener respuesta"]')).not.toBeNull()
      expect(h.root.querySelector('.inquiry-composer .btn-primary')).toBeNull()
      expect(document.activeElement).toBe(box(h))
      expect(one(h, '.inquiry-toggle').getAttribute('aria-expanded')).toBe('false')
      return (h.asked[0] as Asked).answer({ threadId: 't1', answer: 'Because <b>so</b>.\nReally.' }).then(function () {
        expect(texts(h, '.answer .cited')).toEqual(['Because so.', 'Really.'])
        expect(h.root.querySelector('.inquiry-answer b')).toBeNull()
        expect(texts(h, '.inquiry-answer strong')).toEqual(['so'])
        expect(h.root.querySelector('.step-line.live')).toBeNull()
        expect(box(h).readOnly).toBe(false)
        type(h, 'And then?')
        sendButton(h).click()
        expect((h.asked[1] as Asked).body).toStrictEqual({ threadId: 't1', question: 'And then?' })
        return (h.asked[1] as Asked).answer({ threadId: 't1', answer: 'Then this.' })
      }).then(function () {
        expect(texts(h, '.inquiry-mine')).toEqual(['Tú: Why?', 'Tú: And then?'])
        expect(texts(h, '.answer .cited')).toEqual(['Because so.', 'Really.', 'Then this.'])
        expect(h.calls).toEqual([])
      })
      })
    })
  })

  it('sends with Enter, leaves Shift+Enter to the box and ignores a blank question', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () { open(h, 'a')
      type(h, '   ')
      expect(press(h, 13)).toBe(false)
      expect(h.asked.length).toBe(0)
      type(h, 'Why?')
      expect(press(h, 13, true)).toBe(true)
      expect(h.asked.length).toBe(0)
      expect(press(h, 13)).toBe(false)
      expect(h.asked.length).toBe(1)
      })
    })
  })

  it('keeps the next draft, shows interrupted attempts and retries the same question in the conversation', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () {
        open(h, 'a')
        type(h, ' Why?\n ')
        sendButton(h).click()
        expect(box(h).value).toBe('')
        expect(box(h).readOnly).toBe(false)
        type(h, 'Next draft')
        return (h.asked[0] as Asked).fail({ code: 'no_model' })
      }).then(function () {
        expect(one(h, '.notice .notice-title').textContent).toBe('Selecciona un modelo para las consultas en Stylistic Hub.')
        expect(texts(h, '.inquiry-mine')).toEqual(['Tú: Why?'])
        expect(texts(h, '.inquiry-attempt .inquiry-summary-plain .summary-label')).toEqual(['Sin respuesta'])
        expect(h.root.querySelector('.notice [data-notice-action="retry"]')).not.toBeNull()
        expect(box(h).value).toBe('Next draft')
        expect(box(h).readOnly).toBe(false)
        one<HTMLButtonElement>(h, '.notice [data-notice-action="retry"]').click()
        expect(h.root.querySelector('.notice')).toBeNull()
        expect(h.asked.length).toBe(2)
        expect((h.asked[1] as Asked).body).toMatchObject({ question: 'Why?', card: { id: 'a' } })
        return (h.asked[1] as Asked).fail(new Error('offline'))
      }).then(function () {
        expect(one(h, '.notice .notice-title').textContent).toBe('Se cortó la conexión')
        expect(one(h, '.notice .notice-help').textContent).toBe('Comprueba la red y que el Hub siga abierto.')
        expect(box(h).value).toBe('Next draft')
        type(h, 'Why not?')
        sendButton(h).click()
        expect(h.root.querySelector('.notice')).toBeNull()
        expect(one(h, '.notice-line').textContent).toBe('Se cortó la conexión.')
        expect(texts(h, '.inquiry-mine')).toEqual(['Tú: Why?', 'Tú: Why not?'])
        expect(h.asked.length).toBe(3)
        return (h.asked[2] as Asked).answer({ threadId: 't1', answer: 'Yes.' })
      }).then(function () {
        expect(texts(h, '.answer .cited')).toEqual(['Yes.'])
        expect(box(h).value).toBe('')
        expect(one(h, '.notice-line').textContent).toBe('Se cortó la conexión.')
      })
    })
  })

  it('is kept per card: an answer that comes while another card is open waits in its own panel', () => {
    return mount().then(function (h) {
      h.push(review(item('a'), item('b')))
      return settle().then(function () { open(h, 'a')
      type(h, 'About a')
      sendButton(h).click()
      press(h, 27)
      open(h, 'b')
      type(h, 'About b')
      const typed = box(h)
      return (h.asked[0] as Asked).answer({ threadId: 'ta', answer: 'Answer a' }).then(function () {
        expect(box(h)).toBe(typed)
        expect(document.activeElement).toBe(typed)
        expect(h.root.textContent).not.toContain('Answer a')
        press(h, 27)
        open(h, 'a')
        expect(texts(h, '.answer .cited')).toEqual(['Answer a'])
        type(h, 'More a')
        sendButton(h).click()
        expect((h.asked[1] as Asked).body).toStrictEqual({ threadId: 'ta', question: 'More a' })
        press(h, 27)
        open(h, 'b')
        expect(box(h).value).toBe('About b')
        sendButton(h).click()
        expect((h.asked[2] as Asked).body).toMatchObject({ question: 'About b', card: { id: 'b' } })
      })
      })
    })
  })

  it('does not redraw the list when an answer comes after going back', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () { open(h, 'a')
      type(h, 'Why?')
      sendButton(h).click()
      press(h, 27)
      const list = one(h, '.results')
      return (h.asked[0] as Asked).answer({ threadId: 't', answer: 'Late' }).then(function () {
        expect(one(h, '.results')).toBe(list)
      })
      })
    })
  })

  it('ends with its review: a new one closes the panel and starts clean, even with the same card id', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () { open(h, 'a')
      type(h, 'Old question')
      sendButton(h).click()
      h.push({ phase: 'checking', items: [] })
      expect(h.root.querySelector('.inquiry')).toBeNull()
      expect(h.root.querySelector('.hero')).not.toBeNull()
      h.push(review(item('a', 'marked', { suggestedText: 'newer a' })))
      const list = one(h, '.results')
      return (h.asked[0] as Asked).answer({ threadId: 'old', answer: 'Old answer' }).then(function () {
        expect(one(h, '.results')).toBe(list)
        open(h, 'a')
        expect(h.root.textContent).not.toContain('Old')
        expect(box(h).value).toBe('')
        type(h, 'New question')
        sendButton(h).click()
        expect((h.asked[1] as Asked).body).toMatchObject({ question: 'New question', card: { id: 'a', suggestedText: 'newer a' } })
      })
      })
    })
  })

  it('keeps the place of who is reading back, and shows the answer from its question to who is at the end', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () { open(h, 'a')
      const log = one(h, '.inquiry-log')
      Object.defineProperty(log, 'clientHeight', { value: 100 })
      Object.defineProperty(log, 'scrollHeight', { value: 500 })
      const offset = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockReturnValue(300)
      type(h, 'Why?')
      sendButton(h).click()
      log.scrollTop = 20
      return (h.asked[0] as Asked).answer({ threadId: 't', answer: 'One' }).then(function () {
        expect(log.scrollTop).toBe(20)
        type(h, 'More?')
        sendButton(h).click()
        log.scrollTop = 400
        return (h.asked[1] as Asked).answer({ threadId: 't', answer: 'Two' })
      }).then(function () {
        expect(log.scrollTop).toBe(292)
        offset.mockRestore()
      })
      })
    })
  })
})
