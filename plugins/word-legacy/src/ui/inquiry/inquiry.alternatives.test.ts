import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { InquiryAvailability } from '@stylistic/core'
import type { InquiryReply, InquiryRequest } from '@stylistic/hub-client'
import type { Flow, FlowState } from '../../flow/flow.types'
import type { Item } from '../../domain/item/item.types'
import { createLocalPreferences } from '../../domain/preferences/preferences'
import { mountApp } from '../app/app'

/** Builds a synthetic card with the given suggestion overrides. */
function item(overrides: Partial<Item['suggestion']> = {}): Item {
  return {
    suggestion: {
      id: 'a',
      context: 'La tía Bunny estaba borracha.',
      anchor: 'borracha',
      justification: 'Más precisa.',
      category: 'Style',
      severity: 'high',
      type: 'track-change',
      suggestedText: 'cansada',
      ...overrides
    },
    status: 'marked',
    tag: 'stylistic:track-change:a'
  }
}

/** A finished review with the cards given. */
function review(...items: Item[]): FlowState {
  return { phase: 'done', items: items }
}

/** One question the fake hub received, answered by hand. */
interface Asked {
  body: InquiryRequest
  answer(reply: InquiryReply): Promise<void>
}

/** The mounted pane and what it recorded. */
interface Harness {
  root: HTMLElement
  push(state: FlowState): void
  asked: Asked[]
}

/** Lets the pending promises finish. */
function settle(): Promise<void> {
  return new Promise<void>(function (resolve) { setTimeout(resolve, 0) })
}

/** Mounts the real pane over an injected inquiry transport and availability answer. */
function mountPane(availability: InquiryAvailability = { available: true, progress: false }): Promise<Harness> {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const h: Harness = { root: root, push: function () {}, asked: [] }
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
    canInquire: function () { return Promise.resolve(availability.available) },
    inquiryAvailability: function () { return Promise.resolve(availability) },
    inquire: function (body: InquiryRequest) {
      return new Promise<InquiryReply>(function (resolve) {
        h.asked.push({
          body: body,
          answer: function (reply) { resolve(reply); return settle() }
        })
      })
    }
  }
  mountApp(root, {
    createFlow: function (onState) { h.push = onState; return flow },
    hub: function () { throw new Error('no preferences here') },
    inquiries: inquiries,
    prefs: createLocalPreferences({ get: function () { return undefined }, set: function () {} }),
    documentTitle: function () { return undefined },
    watchSelection: function () {}
  })
  return settle().then(function () { return h })
}

/** The first element matching the selector. */
function one<T extends HTMLElement>(h: Harness, selector: string): T {
  const node = h.root.querySelector(selector)
  if (!node) throw new Error('nothing matches ' + selector)
  return node as T
}

/** All elements matching the selector. */
function all<T extends HTMLElement>(h: Harness, selector: string): T[] {
  const out: T[] = []
  const nodes = h.root.querySelectorAll(selector)
  for (let i = 0; i < nodes.length; i++) out.push(nodes[i] as T)
  return out
}

/** The texts of the elements matching the selector. */
function texts(h: Harness, selector: string): string[] {
  const out: string[] = []
  const nodes = h.root.querySelectorAll(selector)
  for (let i = 0; i < nodes.length; i++) out.push((nodes[i] as HTMLElement).textContent || '')
  return out
}

/** Clicks "Consultar" on a card. */
function open(h: Harness, id: string): void {
  one(h, '[data-suggestion-id="' + id + '"] .card-inquire .btn').click()
}

/** Types and sends a question; returns the recorded request. */
function ask(h: Harness, text: string): Asked {
  const box = one<HTMLTextAreaElement>(h, '.inquiry textarea')
  box.value = text
  box.dispatchEvent(new Event('input'))
  one<HTMLButtonElement>(h, '.inquiry-composer .btn-primary').click()
  return h.asked[h.asked.length - 1] as Asked
}

/** A reply carrying one alternative title and the given options. */
function withAlternatives(options: { intent: string; text: string }[], title = 'Otras formas de decirlo'): InquiryReply {
  return { threadId: 't1', answer: 'Respuesta.', alternatives: { title: title, options: options } }
}

/** Two synthetic alternatives with different intents. */
const both = [
  { intent: 'Mantiene la imagen del sueño.', text: 'Primera opción\ncon salto de línea.' },
  { intent: 'Suena más directa.', text: 'Segunda opción.' }
]

beforeEach(function () {
  ;(window as unknown as { requestAnimationFrame: unknown }).requestAnimationFrame = function () { return 0 }
})

afterEach(function () {
  document.body.innerHTML = ''
})

describe('asking for alternatives', () => {
  it('sends alternatives in the question when the hub announced it and draws the reply in the panel', async function () {
    const h = await mountPane({ available: true, progress: false, alternatives: true })
    h.push(review(item()))
    await settle()
    open(h, 'a')
    const pending = ask(h, '¿Otra forma?')
    expect(pending.body.alternatives).toBe(true)
    await pending.answer(withAlternatives(both))
    expect(texts(h, '.alts h3')).toEqual(['Otras formas de decirlo'])
    expect(texts(h, '.alt .new')).toEqual([both[0]?.text, both[1]?.text])
  })

  it('does not send alternatives when the hub did not announce it', async function () {
    const h = await mountPane({ available: true, progress: false })
    h.push(review(item()))
    await settle()
    open(h, 'a')
    const pending = ask(h, '¿Otra forma?')
    expect(pending.body.alternatives).toBeUndefined()
    expect('alternatives' in pending.body).toBe(false)
  })
})

describe('the alternatives section', () => {
  it('sits after the answer text and before the sources, with the title, each intent and the full text', async function () {
    const h = await mountPane({ available: true, progress: false, alternatives: true })
    h.push(review(item()))
    await settle()
    open(h, 'a')
    const pending = ask(h, '¿Otra forma?')
    await pending.answer({
      threadId: 't1',
      answer: 'Respuesta [1].',
      sources: [{ number: 1, title: 'Fuente', url: 'https://example.org/a', kind: 'specialist' }],
      alternatives: {
        title: 'Otras formas de decirlo',
        options: [
          { intent: 'Mantiene <b>la imagen</b>.', text: 'Primera opción\ncon salto de línea.' },
          { intent: 'Suena más directa.', text: 'Segunda <b>opción</b>.' }
        ]
      }
    })
    const answer = one(h, '.inquiry-answer')
    const children: string[] = []
    for (let i = 0; i < answer.children.length; i++) children.push((answer.children[i] as HTMLElement).className)
    expect(children).toEqual(['answer-head', 'cited has-citations', 'alts inquiry-alts', 'sources inquiry-sources'])
    expect(one(h, '.alts h3').tagName).toBe('H3')
    expect(texts(h, '.alts h3')).toEqual(['Otras formas de decirlo'])
    expect(all(h, '.alts ul > li.alt').length).toBe(2)
    expect(texts(h, '.alts .alt > .small')).toEqual(['Mantiene <b>la imagen</b>.', 'Suena más directa.'])
    expect(texts(h, '.alts .alt .new')).toEqual(['Primera opción\ncon salto de línea.', 'Segunda <b>opción</b>.'])
    expect(one(h, '.alts .alt .new').querySelector('b')).toBeNull()
    expect(h.root.textContent).not.toContain('Usar esta alternativa')
  })

  it('starts closed, opens in place keeping focus and scroll, and keeps each option state after another answer', async function () {
    const h = await mountPane({ available: true, progress: false, alternatives: true })
    h.push(review(item()))
    await settle()
    open(h, 'a')
    const first = ask(h, '¿Otra forma?')
    await first.answer(withAlternatives(both))
    const log = one(h, '.inquiry-log')
    log.scrollTop = 37
    const toggles = all<HTMLButtonElement>(h, '.alt .diff-toggle')
    const diffs = all<HTMLElement>(h, '.alt .diff')
    expect(toggles.length).toBe(2)
    expect(toggles[0]?.getAttribute('aria-expanded')).toBe('false')
    expect(toggles[0]?.getAttribute('aria-describedby')).toBe('inquiry-intent-0-0')
    expect(toggles[1]?.getAttribute('aria-describedby')).toBe('inquiry-intent-0-1')
    expect(all(h, '.alt > .small')[0]?.id).toBe('inquiry-intent-0-0')
    expect(all(h, '.alt > .small')[1]?.id).toBe('inquiry-intent-0-1')
    expect(diffs[0]?.hidden).toBe(true)
    const text = one(h, '.alt .new')
    expect(text.hidden).toBe(false)

    const toggle = toggles[0] as HTMLButtonElement
    const diff = diffs[0] as HTMLElement
    toggle.focus()
    expect(document.activeElement).toBe(toggle)
    toggle.click()
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(diff.hidden).toBe(false)
    expect(text.hidden).toBe(false)
    expect(document.activeElement).toBe(toggle)
    expect(log.scrollTop).toBe(37)

    const chips = all<HTMLButtonElement>(h, '.alt .chip')
    expect(chips.map(function (chip) { return chip.textContent })).toEqual(['Original', 'Sugerencia inicial', 'Original', 'Sugerencia inicial'])
    expect(chips[0]?.getAttribute('aria-pressed')).toBe('false')
    expect(chips[1]?.getAttribute('aria-pressed')).toBe('true')
    const original = chips[0] as HTMLButtonElement
    original.focus()
    original.click()
    expect(original.getAttribute('aria-pressed')).toBe('true')
    expect(chips[1]?.getAttribute('aria-pressed')).toBe('false')
    expect(document.activeElement).toBe(original)
    expect(log.scrollTop).toBe(37)

    const second = ask(h, '¿Y ahora?')
    await second.answer({ threadId: 't1', answer: 'Otra respuesta.' })
    expect(one(h, '.alt .diff-toggle')).toBe(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(diff.hidden).toBe(false)
    expect(original.getAttribute('aria-pressed')).toBe('true')
    expect(chips[1]?.getAttribute('aria-pressed')).toBe('false')
    expect(chips[2]?.getAttribute('aria-pressed')).toBe('false')
    expect(chips[3]?.getAttribute('aria-pressed')).toBe('true')
    expect(toggles[1]?.getAttribute('aria-expanded')).toBe('false')
  })

  it('offers only the bases the card has, choosing the suggestion first', async function () {
    const h = await mountPane({ available: true, progress: false, alternatives: true })
    h.push(review(item()))
    await settle()
    open(h, 'a')
    const pending = ask(h, '¿Otra forma?')
    await pending.answer(withAlternatives(both))
    const chips = all<HTMLButtonElement>(h, '.alt .chip')
    expect(chips.length).toBe(4)
    expect(chips[0]?.textContent).toBe('Original')
    expect(chips[1]?.textContent).toBe('Sugerencia inicial')
    expect(chips[0]?.getAttribute('aria-pressed')).toBe('false')
    expect(chips[1]?.getAttribute('aria-pressed')).toBe('true')
  })

  it('has one chosen Original chip for a deletion and for a comment', async function () {
    const deletion = await mountPane({ available: true, progress: false, alternatives: true })
    deletion.push(review(item({ suggestedText: '' })))
    await settle()
    open(deletion, 'a')
    const first = ask(deletion, '¿Otra forma?')
    await first.answer(withAlternatives([both[0] as { intent: string; text: string }]))
    expect(texts(deletion, '.alt .chip')).toEqual(['Original'])
    expect(one<HTMLButtonElement>(deletion, '.alt .chip').getAttribute('aria-pressed')).toBe('true')

    document.body.innerHTML = ''
    const comment = await mountPane({ available: true, progress: false, alternatives: true })
    comment.push(review(item({ type: 'comment-only', suggestedText: undefined })))
    await settle()
    open(comment, 'a')
    const second = ask(comment, '¿Otra forma?')
    await second.answer(withAlternatives([both[0] as { intent: string; text: string }]))
    expect(texts(comment, '.alt .chip')).toEqual(['Original'])
    expect(one<HTMLButtonElement>(comment, '.alt .chip').getAttribute('aria-pressed')).toBe('true')
  })

  it('draws no toggle when the card has no base text', async function () {
    const h = await mountPane({ available: true, progress: false, alternatives: true })
    h.push(review(item({ anchor: '', type: 'comment-only', suggestedText: undefined })))
    await settle()
    open(h, 'a')
    const pending = ask(h, '¿Otra forma?')
    await pending.answer(withAlternatives([both[0] as { intent: string; text: string }]))
    expect(texts(h, '.alts .alt .new')).toEqual([both[0]?.text])
    expect(h.root.querySelector('.alt .diff-toggle')).toBeNull()
    expect(h.root.querySelector('.alt .diff')).toBeNull()
  })

  it('draws real del and ins with the screen-reader text and switches base in place', async function () {
    const h = await mountPane({ available: true, progress: false, alternatives: true })
    h.push(review(item({ anchor: 'El gato duerme.', suggestedText: 'El gato descansa.' })))
    await settle()
    open(h, 'a')
    const pending = ask(h, '¿Otra forma?')
    await pending.answer(withAlternatives([{ intent: 'Cambia el verbo.', text: 'El gato corre.' }]))
    const toggle = one<HTMLButtonElement>(h, '.alt .diff-toggle')
    toggle.click()
    const diff = one(h, '.alt .diff')
    expect(one(h, '.bases').getAttribute('role')).toBe('group')
    expect(one(h, '.bases').getAttribute('aria-label')).toBe('Comparar con')
    expect(texts(h, '.bases .small')).toEqual(['Comparar con'])
    const del = one(h, '.diff-text del')
    const ins = one(h, '.diff-text ins')
    expect(del.tagName).toBe('DEL')
    expect(ins.tagName).toBe('INS')
    expect(del.textContent).toBe('[se quita: descansa]')
    expect(ins.textContent).toBe('[se añade: corre]')
    expect(del.querySelector('.sr-only')).not.toBeNull()
    expect(ins.querySelector('.sr-only')).not.toBeNull()
    expect(diff.querySelector('.diff-text')).not.toBeNull()
    const original = all<HTMLButtonElement>(h, '.bases .chip')[0] as HTMLButtonElement
    original.click()
    const nextDel = one(h, '.diff-text del')
    expect(nextDel.textContent).toBe('[se quita: duerme]')
  })

  it('keeps a change at the start apart from the other one', async function () {
    const h = await mountPane({ available: true, progress: false, alternatives: true })
    h.push(review(item({ anchor: 'El barco', suggestedText: 'El barco' })))
    await settle()
    open(h, 'a')
    const pending = ask(h, '¿Otra forma?')
    await pending.answer(withAlternatives([{ intent: 'Cambia el principio.', text: 'La barca' }]))
    one<HTMLButtonElement>(h, '.alt .diff-toggle').click()
    const text = one(h, '.diff-text')
    const del = one(h, '.diff-text del')
    const ins = one(h, '.diff-text ins')
    expect(del.textContent).toBe('[se quita: El barco]')
    expect(ins.textContent).toBe('[se añade: La barca]')
    const nodes = text.childNodes
    expect(nodes[0]).toBe(del)
    expect(nodes[1]?.nodeType).toBe(3)
    expect(nodes[1]?.nodeValue).toBe(' ')
    expect(nodes[2]).toBe(ins)
    expect(nodes.length).toBe(3)
  })

  it('draws a turn without alternatives exactly as before', async function () {
    const h = await mountPane({ available: true, progress: false, alternatives: true })
    h.push(review(item()))
    await settle()
    open(h, 'a')
    const pending = ask(h, '¿Por qué?')
    await pending.answer({
      threadId: 't1',
      answer: 'Porque sí [1].',
      sources: [{ number: 1, title: 'Fuente', url: 'https://example.org/a', kind: 'web' }]
    })
    const answer = one(h, '.inquiry-answer')
    const children: string[] = []
    for (let i = 0; i < answer.children.length; i++) children.push((answer.children[i] as HTMLElement).className)
    expect(children).toEqual(['answer-head', 'cited has-citations', 'sources inquiry-sources'])
    expect(answer.querySelector('.alts')).toBeNull()
  })
})
