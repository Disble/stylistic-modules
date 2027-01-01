import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Flow, FlowState } from '../../flow/flow.types'
import type { Item } from '../../domain/item/item.types'
import type { InquiryRequest } from '@stylistic/hub-client'
import { createLocalPreferences } from '../../domain/preferences/preferences'
import { mountApp } from './app'

/** Builds a pending or failed card with optional update fields. */
function item(id: string, extra: Partial<Item> = {}, overrides: Partial<Item['suggestion']> = {}): Item {
  return {
    suggestion: {
      id: id,
      context: 'El perro corre rápido',
      anchor: 'perro',
      justification: 'Más preciso',
      category: 'Estilo',
      severity: 'high',
      type: 'track-change',
      suggestedText: 'gato',
      ...overrides
    },
    status: 'marked',
    tag: 'stylistic:track-change:' + id,
    target: { paragraph: 0, text: 'perro', occurrence: 0, occurrences: 1 },
    ...extra
  }
}

/** One proposal update the pane sent to the flow. */
interface UpdateCall {
  id: string
  text: string
  origin?: 'alternative' | 'author'
}

/** The mounted pane and what it recorded. */
interface Harness {
  root: HTMLElement
  push(state: FlowState): void
  calls: string[]
  updates: UpdateCall[]
  asked: InquiryRequest[]
  answer(reply: unknown): Promise<void>
}

/** Lets pending promises and timers run. */
function settle(): Promise<void> {
  return new Promise<void>(function (resolve) { setTimeout(resolve, 0) })
}

/** Mounts the pane over a fake flow that can update a card's proposal. */
function mount(options: {
  available?: boolean
  alternatives?: boolean
  proposalText?: boolean
  update?: (id: string, text: string, origin?: 'alternative' | 'author', push?: (state: FlowState) => void) => Promise<unknown>
} = {}): Harness {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const h: Harness = { root: root, push: function () {}, calls: [], updates: [], asked: [], answer: function () { return Promise.resolve() } }
  let push: (state: FlowState) => void = function () {}
  let current: FlowState = { phase: 'done', items: [] }
  h.push = function (state) { current = state; push(state) }
  let replyResolve: ((reply: unknown) => Promise<void>) | undefined
  const flow: Flow = {
    analyze: function () { return Promise.resolve() },
    restore: function () { return Promise.resolve(false) },
    clearLedger: function () { return Promise.resolve() },
    discardFailed: function () { return function () {} },
    retryQuery: function () { return Promise.resolve() },
    cancel: function () { return Promise.resolve() },
    resolve: function (id, action) { h.calls.push('resolve ' + id + ' ' + action); return Promise.resolve() },
    reveal: function (id) { h.calls.push('reveal ' + id); return Promise.resolve() },
    updateSuggestion: function (id, text, origin) {
      h.updates.push({ id: id, text: text, origin: origin })
      if (options.update) return options.update(id, text, origin, h.push) as Promise<never>
      const items = current.items.map(function (card) {
        if (card.suggestion.id !== id) return card
        const initial = card.initialText !== undefined ? card.initialText : (card.suggestion.suggestedText || '')
        const suggestion = { ...card.suggestion, suggestedText: text }
        const updated: Item = { ...card, suggestion: suggestion }
        if (text === initial) {
          delete updated.initialText
          delete updated.origin
        } else {
          updated.initialText = initial
          updated.origin = origin || card.origin
        }
        return updated
      })
      h.push({ phase: 'done', items: items })
      return Promise.resolve({ status: 'updated' })
    }
  }
  const inquiries = {
    canInquire: function () { return Promise.resolve(options.available !== false) },
    inquiryAvailability: function () {
      return Promise.resolve({ available: options.available !== false, progress: false, alternatives: options.alternatives === true, proposalText: options.proposalText === true })
    },
    inquire: function (body: InquiryRequest) {
      h.asked.push(body)
      return new Promise(function (resolve) {
        replyResolve = function (reply) { resolve(reply as never); return settle() }
      }) as Promise<{ threadId: string; answer: string }>
    }
  }
  mountApp(root, {
    createFlow: function (onState) { push = onState; return flow },
    hub: function () { throw new Error('no preferences here') },
    inquiries: inquiries,
    prefs: createLocalPreferences({ get: function () { return undefined }, set: function () {} }),
    documentTitle: function () { return undefined },
    watchSelection: function () {}
  })
  h.answer = function (reply) {
    if (!replyResolve) throw new Error('no pending question')
    const resolve = replyResolve
    replyResolve = undefined
    return resolve(reply)
  }
  return h
}

/** The element matching the selector, or an error. */
function one<T extends HTMLElement>(root: HTMLElement, selector: string): T {
  const node = root.querySelector(selector)
  if (!node) throw new Error('nothing matches ' + selector)
  return node as T
}

/** The button whose visible text is `label`. */
function button(root: HTMLElement, label: string): HTMLButtonElement {
  const nodes = root.querySelectorAll('button')
  for (let i = 0; i < nodes.length; i++) {
    if ((nodes[i] as HTMLElement).textContent === label) return nodes[i] as HTMLButtonElement
  }
  throw new Error('no button ' + label)
}

/** The card of one suggestion. */
function card(root: HTMLElement, id: string): HTMLElement {
  return one(root, '[data-suggestion-id="' + id + '"]')
}

beforeEach(function () {
  ;(window as unknown as { requestAnimationFrame: unknown }).requestAnimationFrame = function () { return 0 }
})

afterEach(function () {
  document.body.innerHTML = ''
})

describe('editing a pending proposal on the card', () => {
  it('offers Editar and Consultar only on a pending card with a mark that can be changed', async function () {
    const h = mount()
    await settle()
    h.push({
      phase: 'done',
      items: [
        item('a'),
        item('c', {}, { type: 'comment-only', suggestedText: undefined }),
        item('f', { status: 'failed', reason: 'not-found' })
      ]
    })
    await settle()
    expect(button(card(h.root, 'a'), 'Editar')).toBeDefined()
    expect(button(card(h.root, 'a'), 'Consultar')).toBeDefined()
    expect(card(h.root, 'c').querySelector('.card-edit')).toBeNull()
    expect(button(card(h.root, 'c'), 'Consultar')).toBeDefined()
    expect(card(h.root, 'f').querySelector('.more')).toBeNull()
    h.push({ phase: 'done', tracked: true, items: [item('t')] })
    await settle()
    expect(card(h.root, 't').querySelector('.card-edit')).toBeNull()
    expect(card(h.root, 't').textContent).toContain('No se puede cambiar esta propuesta')
  })

  it('opens the field with the current proposal, focus at the end and the approved actions', async function () {
    const h = mount()
    await settle()
    h.push({ phase: 'done', items: [item('a')] })
    await settle()
    button(card(h.root, 'a'), 'Editar').click()
    const field = one<HTMLTextAreaElement>(card(h.root, 'a'), '.field textarea')
    expect(field.value).toBe('gato')
    expect(field.getAttribute('rows')).toBe('2')
    expect(one(card(h.root, 'a'), '.field label').textContent).toBe('Tu propuesta')
    expect(document.activeElement).toBe(field)
    expect(field.selectionStart).toBe('gato'.length)
    expect(field.selectionEnd).toBe('gato'.length)
    expect(button(card(h.root, 'a'), 'Guardar propuesta').className).toContain('btn-primary')
    expect(button(card(h.root, 'a'), 'Cancelar')).toBeDefined()
    for (const hidden of ['Aceptar', 'Rechazar', 'Editar', 'Consultar']) {
      const nodes = card(h.root, 'a').querySelectorAll('button')
      for (let i = 0; i < nodes.length; i++) expect((nodes[i] as HTMLElement).textContent).not.toBe(hidden)
    }
    field.value = '   '
    field.dispatchEvent(new Event('input'))
    expect((button(card(h.root, 'a'), 'Guardar propuesta') as HTMLButtonElement).disabled).toBe(true)
    expect(card(h.root, 'a').textContent).toContain('Escribe un texto para poder guardarlo.')
    field.value = 'nuevo'
    field.dispatchEvent(new Event('input'))
    expect((button(card(h.root, 'a'), 'Guardar propuesta') as HTMLButtonElement).disabled).toBe(false)
    expect(card(h.root, 'a').textContent).not.toContain('Escribe un texto para poder guardarlo.')
  })

  it('saving the same text only closes the field, without calling the operation', async function () {
    const h = mount()
    await settle()
    h.push({ phase: 'done', items: [item('a')] })
    await settle()
    button(card(h.root, 'a'), 'Editar').click()
    button(card(h.root, 'a'), 'Guardar propuesta').click()
    await settle()
    expect(h.updates).toEqual([])
    expect(card(h.root, 'a').querySelector('.field')).toBeNull()
    expect(document.activeElement?.textContent).toBe('Editar')
  })

  it('saves once on double click, keeps the suggestion pending, announces it and returns focus to Editar', async function () {
    const h = mount()
    await settle()
    h.push({ phase: 'done', items: [item('a')] })
    await settle()
    button(card(h.root, 'a'), 'Editar').click()
    const field = one<HTMLTextAreaElement>(card(h.root, 'a'), '.field textarea')
    field.value = 'nuevo'
    field.dispatchEvent(new Event('input'))
    const save = button(card(h.root, 'a'), 'Guardar propuesta')
    save.click()
    save.click()
    await settle()
    expect(h.updates).toEqual([{ id: 'a', text: 'nuevo', origin: 'author' }])
    expect(card(h.root, 'a').querySelector('.field')).toBeNull()
    expect(one(card(h.root, 'a'), '.card-live').textContent).toBe('Propuesta guardada. La sugerencia sigue pendiente.')
    expect(document.activeElement?.textContent).toBe('Editar')
    expect(card(h.root, 'a').textContent).toContain('Propuesta inicial: gato')
    expect(button(card(h.root, 'a'), 'Restaurar')).toBeDefined()
    expect(button(card(h.root, 'a'), 'Restaurar').getAttribute('aria-label')).toBe('Restaurar propuesta inicial')
    expect(button(card(h.root, 'a'), 'Aceptar')).toBeDefined()
    expect(h.calls).toEqual([])
  })

  it('cancels without writing, announces it and returns focus to Editar', async function () {
    const h = mount()
    await settle()
    h.push({ phase: 'done', items: [item('a')] })
    await settle()
    button(card(h.root, 'a'), 'Editar').click()
    button(card(h.root, 'a'), 'Cancelar').click()
    await settle()
    expect(h.updates).toEqual([])
    expect(card(h.root, 'a').querySelector('.field')).toBeNull()
    expect(one(card(h.root, 'a'), '.card-live').textContent).toBe('Edición cancelada. Se conserva la propuesta anterior.')
    expect(document.activeElement?.textContent).toBe('Editar')
  })

  it('restores the initial proposal through the same operation and announces it', async function () {
    const h = mount()
    await settle()
    h.push({ phase: 'done', items: [item('a', { initialText: 'gato', origin: 'author' }, { suggestedText: 'nuevo' })] })
    await settle()
    expect(one(card(h.root, 'a'), '.changed .small').textContent).toBe('Propuesta inicial: gato')
    expect(button(card(h.root, 'a'), 'Restaurar').getAttribute('aria-label')).toBe('Restaurar propuesta inicial')
    button(card(h.root, 'a'), 'Restaurar').click()
    await settle()
    expect(h.updates.length).toBe(1)
    expect(h.updates[0]?.id).toBe('a')
    expect(h.updates[0]?.text).toBe('gato')
    expect(card(h.root, 'a').querySelector('.changed')).toBeNull()
    expect(one(card(h.root, 'a'), '.card-live').textContent).toBe('Propuesta inicial restaurada. La sugerencia sigue pendiente.')
    expect(document.activeElement?.textContent).toBe('Editar')
  })

  it('keeps the field text and shows the failed message when Word cannot change the proposal', async function () {
    const h = mount({
      update: function () { return Promise.resolve({ status: 'failed' }) }
    })
    await settle()
    h.push({ phase: 'done', items: [item('a', { initialText: 'gato', origin: 'author' }, { suggestedText: 'nuevo' })] })
    await settle()
    button(card(h.root, 'a'), 'Editar').click()
    const field = one<HTMLTextAreaElement>(card(h.root, 'a'), '.field textarea')
    field.value = 'autor'
    field.dispatchEvent(new Event('input'))
    button(card(h.root, 'a'), 'Guardar propuesta').click()
    await settle()
    expect(one<HTMLTextAreaElement>(card(h.root, 'a'), '.field textarea').value).toBe('autor')
    expect(card(h.root, 'a').textContent).toContain('No se pudo cambiar la propuesta. La sugerencia sigue como estaba.')
    expect(card(h.root, 'a').querySelector('.diff-suggested')).toBeNull()
    expect(document.activeElement).toBe(one(card(h.root, 'a'), '.field textarea'))
    button(card(h.root, 'a'), 'Cancelar').click()
    await settle()
    expect(one(card(h.root, 'a'), '.diff-suggested').textContent).toBe('nuevo')
  })
})

describe('the approved card order', () => {
  it('draws the normal card as category, original, proposal, initial proposal, reason, actions and more', async function () {
    const h = mount()
    await settle()
    h.push({ phase: 'done', items: [item('a', { initialText: 'gato', origin: 'author' }, { suggestedText: 'nuevo' })] })
    await settle()
    const root = card(h.root, 'a')
    const nodes = root.querySelectorAll('.badges, .diff-original, .diff-suggested, .changed, .card-justification, .card-footer, .more')
    const order: string[] = []
    for (let i = 0; i < nodes.length; i++) order.push((nodes[i] as HTMLElement).className.split(' ')[0] as string)
    expect(order).toEqual(['badges', 'diff-original', 'diff-suggested', 'changed', 'card-justification', 'card-footer', 'more'])
    expect(one(root, '.card-area').nextElementSibling?.className).toBe('changed')
  })

  it('draws the editing card as category, original, field and reason, without proposal, initial proposal or actions', async function () {
    const h = mount()
    await settle()
    h.push({ phase: 'done', items: [item('a', { initialText: 'gato', origin: 'author' }, { suggestedText: 'nuevo' })] })
    await settle()
    button(card(h.root, 'a'), 'Editar').click()
    const root = card(h.root, 'a')
    const nodes = root.querySelectorAll('.badges, .diff-original, .field, .card-justification')
    const order: string[] = []
    for (let i = 0; i < nodes.length; i++) order.push((nodes[i] as HTMLElement).className.split(' ')[0] as string)
    expect(order).toEqual(['badges', 'diff-original', 'field', 'card-justification'])
    expect(one(root, '.card-area').nextElementSibling?.className).toBe('field')
    for (const hidden of ['.diff-suggested', '.changed', '.card-footer', '.more', '.card-note']) {
      expect(root.querySelector(hidden)).toBeNull()
    }
  })
})

describe('choosing an alternative from the inquiry', () => {
  const both = [{ intent: 'Mantiene la idea.', text: 'La perra duerme.' }]

  function reply() {
    return {
      threadId: 't1',
      answer: 'Puedes decirlo así.',
      alternatives: { title: 'Otras formas de decirlo', options: both }
    }
  }

  async function ask(h: Harness): Promise<void> {
    const box = one<HTMLTextAreaElement>(h.root, '.inquiry textarea')
    box.value = '¿Otra forma?'
    box.dispatchEvent(new Event('input'))
    one<HTMLButtonElement>(h.root, '.inquiry-composer .btn-primary').click()
    await settle()
    await h.answer(reply())
  }

  it('shows Usar esta alternativa between the option text and Ver diferencias, described by its intent, and opens the field with that text', async function () {
    const h = mount({ available: true, alternatives: true })
    await settle()
    h.push({ phase: 'done', items: [item('a')] })
    await settle()
    button(card(h.root, 'a'), 'Consultar').click()
    await settle()
    await ask(h)
    const option = one(h.root, '.alt')
    const children = Array.prototype.map.call(option.children, function (node: Element) { return (node as HTMLElement).className })
    expect(children[0]).toBe('small inquiry-alt-intent')
    expect(children[1]).toBe('new inquiry-alt-text')
    expect(children[2]).toContain('use-alternative')
    expect(children[3]).toContain('inquiry-alt-diff')
    const use = button(option, 'Usar esta alternativa')
    expect(use.className).toContain('btn-block')
    expect(use.getAttribute('aria-describedby')).toBe(one(option, '.small').id)
    expect(h.root.textContent).toContain('Se abre en la tarjeta para que la revises. El documento no cambia hasta que aceptes.')
    use.click()
    await settle()
    expect(h.root.querySelector('.inquiry')).toBeNull()
    const field = one<HTMLTextAreaElement>(card(h.root, 'a'), '.field textarea')
    expect(field.value).toBe('La perra duerme.')
    expect(document.activeElement).toBe(field)
    expect(h.updates).toEqual([])
  })

  it('does not offer Usar esta alternativa on a comment-only card', async function () {
    const h = mount({ available: true, alternatives: true })
    await settle()
    h.push({ phase: 'done', items: [item('c', {}, { type: 'comment-only', suggestedText: undefined })] })
    await settle()
    button(card(h.root, 'c'), 'Consultar').click()
    await settle()
    await ask(h)
    expect(h.root.querySelector('.alts .alt .new')?.textContent).toBe('La perra duerme.')
    expect(h.root.querySelector('.alt .use-alternative')).toBeNull()
  })

  it('keeps the conversation through edits before and after the first question, shows the current proposal in the reference and compares with the initial proposal in Sugerencia inicial', async function () {
    const h = mount({ available: true, alternatives: true, proposalText: true })
    await settle()
    h.push({ phase: 'done', items: [item('a', {}, { suggestedText: 'gato' })] })
    await settle()
    button(card(h.root, 'a'), 'Editar').click()
    let field = one<HTMLTextAreaElement>(card(h.root, 'a'), '.field textarea')
    field.value = 'turquesa'
    field.dispatchEvent(new Event('input'))
    button(card(h.root, 'a'), 'Guardar propuesta').click()
    await settle()
    button(card(h.root, 'a'), 'Consultar').click()
    await settle()
    await ask(h)
    expect(h.asked[0]).toMatchObject({ card: { suggestedText: 'turquesa' } })
    expect(one(h.root, '.ref-detail .diff-suggested').textContent).toBe('turquesa')
    one<HTMLButtonElement>(h.root, '.consult-head .btn').click()
    await settle()
    button(card(h.root, 'a'), 'Editar').click()
    field = one<HTMLTextAreaElement>(card(h.root, 'a'), '.field textarea')
    field.value = 'nuevo'
    field.dispatchEvent(new Event('input'))
    button(card(h.root, 'a'), 'Guardar propuesta').click()
    await settle()
    button(card(h.root, 'a'), 'Consultar').click()
    await settle()
    expect(one(h.root, '.answer .cited').textContent).toContain('Puedes decirlo así.')
    expect(one(h.root, '.ref-detail .diff-suggested').textContent).toBe('nuevo')
    await ask(h)
    expect(h.asked[1]).toMatchObject({ threadId: 't1', question: '¿Otra forma?', currentText: 'nuevo' })
    const toggle = one<HTMLButtonElement>(h.root, '.alt .diff-toggle')
    toggle.click()
    const removed = one(h.root, '.alt .diff-text del').textContent || ''
    expect(removed).toContain('gato')
    expect(removed).not.toContain('nuevo')
  })
})
