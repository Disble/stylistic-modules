import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Flow, FlowState } from '../../flow/flow.types'
import type { Item } from '../../domain/item/item.types'
import type { Hub } from '@stylistic/hub-client'
import { createLocalPreferences } from '../../domain/preferences/preferences'
import { mountApp } from './app'
import type { AppEnv } from './app.types'

/** Builds a card item with the chosen category and status. */
function item(id: string, status: Item['status'], category = 'Estilo'): Item {
  return {
    suggestion: {
      id: id,
      context: 'c',
      anchor: 'ancla ' + id,
      justification: 'por qué ' + id,
      category: category,
      severity: 'high',
      type: 'track-change',
      suggestedText: 'nuevo ' + id
    },
    status: status,
    tag: 'stylistic:track-change:' + id
  }
}

/** The mounted pane and what it recorded. */
interface Harness {
  root: HTMLElement
  push(state: FlowState): void
  calls: string[]
  settle(): Promise<void>
}

/** Mounts the pane with a fake flow and no saved review. */
function mount(): Harness {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const calls: string[] = []
  let push: (state: FlowState) => void = function () {}
  const flow: Flow = {
    analyze: function () { return Promise.resolve() },
    restore: function () { return Promise.resolve(false) },
    clearLedger: function () { return Promise.resolve() },
    discardFailed: function (ids) { calls.push('discard ' + ids.join(',')); return function () { calls.push('undo') } },
    retryQuery: function () { return Promise.resolve() },
    cancel: function () { return Promise.resolve() },
    resolve: function (id, action) { calls.push('resolve ' + id + ' ' + action); return Promise.resolve() },
    reveal: function (id) { calls.push('reveal ' + id); return Promise.resolve() }
  }
  const hub = {
    preferences: function () { return Promise.resolve({ correctionInstructions: 'vigila', correctionInstructionsMaxLength: 4000 }) },
    savePreferences: function (text: string | null) { return Promise.resolve({ correctionInstructions: text, correctionInstructionsMaxLength: 4000 }) }
  } as unknown as Hub
  const env: AppEnv = {
    createFlow: function (onState) { push = onState; return flow },
    hub: function () { return hub },
    inquiries: { canInquire: function () { return Promise.resolve(false) }, inquire: function () { return Promise.reject(new Error('no')) } },
    prefs: createLocalPreferences({ get: function () { return undefined }, set: function () {} }),
    documentTitle: function () { return 'Mi novela.docx' },
    watchSelection: function () {}
  }
  mountApp(root, env)
  return {
    root: root,
    push: function (state) { push(state) },
    calls: calls,
    settle: function () { return new Promise<void>(function (resolve) { setTimeout(resolve, 0) }) }
  }
}

/** All elements the selector finds. */
function all(root: ParentNode, selector: string): HTMLElement[] {
  const out: HTMLElement[] = []
  const nodes = root.querySelectorAll(selector)
  for (let i = 0; i < nodes.length; i++) out.push(nodes[i] as HTMLElement)
  return out
}

/** The texts of the elements the selector finds. */
function texts(root: ParentNode, selector: string): string[] {
  return all(root, selector).map(function (node) { return node.textContent || '' })
}

/** The one element the selector finds. */
function one<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const node = root.querySelector(selector) as T | null
  if (!node) throw new Error('missing ' + selector)
  return node
}

/** Clicks the trigger that opens or closes the filter panel. */
function togglePanel(h: Harness): void {
  one<HTMLButtonElement>(h.root, '.filter-trigger').click()
}

/** Clicks one option of the open filter panel. */
function choose(h: Harness, group: string, value: string): void {
  one<HTMLButtonElement>(h.root, '.filter-panel [data-filter-group="' + group + '"][data-filter-value="' + value + '"]').click()
}

/** The panel options of a group as label:count. */
function optionsOf(h: Harness, group: string): string[] {
  return all(h.root, '.filter-panel [data-filter-group="' + group + '"]').map(function (chip) {
    const label = chip.querySelector('.chip-label')
    const count = chip.querySelector('.chip-count')
    return (label ? label.textContent : '') + ':' + (count ? count.textContent : '')
  })
}

/** The visible card ids in document order. */
function visibleIds(h: Harness): string[] {
  return all(h.root, '.card[data-suggestion-id]').map(function (card) { return card.getAttribute('data-suggestion-id') || '' })
}

/** Selects one option of a group from the closed bar. */
function selectOnly(h: Harness, group: string, value: string): void {
  togglePanel(h)
  choose(h, group, value)
  togglePanel(h)
}

/** The synthetic layout sizes of the closed active-filter rail. */
interface Layout {
  rowWidth: number
  viewportWidth: number
  scrollWidth: number
}

/** Replaces the layout measurements the rail reads. */
function useLayout(layout: Layout): void {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: function (this: HTMLElement) {
      if (this.classList.contains('filter-selected-row')) return layout.rowWidth
      if (this.classList.contains('rail-viewport')) return layout.viewportWidth
      return 0
    }
  })
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
    configurable: true,
    get: function (this: HTMLElement) {
      if (this.classList.contains('rail-viewport')) return layout.scrollWidth
      return 0
    }
  })
}

beforeEach(function () {
  ;(window as unknown as { requestAnimationFrame: unknown }).requestAnimationFrame = function () { return 0 }
})

afterEach(function () {
  document.body.innerHTML = ''
  delete (HTMLElement.prototype as unknown as { clientWidth?: number }).clientWidth
  delete (HTMLElement.prototype as unknown as { scrollWidth?: number }).scrollWidth
})

describe('the category and state filter area', () => {
  it('replaces the severity chips and keeps severity on the cards (S1)', async function () {
    const h = mount()
    await h.settle()
    h.push({ phase: 'done', items: [item('a', 'marked', 'Estilo')] })
    expect(texts(h.root, '.filters .chip-label')).toEqual(['Todas'])
    expect(one(h.root, '.filters').textContent).not.toContain('Alta')
    expect(one(h.root, '.filters').textContent).not.toContain('Media')
    expect(one(h.root, '.filters').textContent).not.toContain('Baja')
    expect(texts(h.root, '.card .severity')).toEqual(['alta'])
    togglePanel(h)
    expect(texts(h.root, '.filter-group-label')).toEqual(['Categoría', 'Estado'])
    expect(one(h.root, '.filters').textContent).not.toContain('Alta')
  })

  it('lists the known categories in the artboard order and the four states, counting unknown categories in Todas (S2)', async function () {
    const h = mount()
    await h.settle()
    h.push({
      phase: 'done',
      items: [
        item('e', 'accepted', 'Estilo'),
        item('o', 'accepted', 'Ortografía'),
        item('u', 'marked', 'Cohesión')
      ]
    })
    expect(visibleIds(h)).toEqual(['u', 'e', 'o'])
    togglePanel(h)
    expect(optionsOf(h, 'categories')).toEqual([
      'Todas:3',
      'Estilo:1',
      'Puntuación:0',
      'Léxico:0',
      'Gramática:0',
      'Tipografía:0',
      'Ortografía:1'
    ])
    expect(optionsOf(h, 'states')).toEqual(['Todas:3', 'Por revisar:1', 'Aceptadas:2', 'Rechazadas:0', 'No aplicadas:0'])
    choose(h, 'categories', 'estilo')
    togglePanel(h)
    expect(visibleIds(h)).toEqual(['e'])
    togglePanel(h)
    choose(h, 'categories', 'all')
    togglePanel(h)
    expect(visibleIds(h)).toEqual(['u', 'e', 'o'])
  })

  it('adds choices inside a group, combines the two groups and clears only one group with Todas (S3)', async function () {
    const h = mount()
    await h.settle()
    h.push({
      phase: 'done',
      items: [
        item('er', 'rejected', 'Estilo'),
        item('ea', 'accepted', 'Estilo'),
        item('or', 'rejected', 'Ortografía'),
        item('oa', 'accepted', 'Ortografía')
      ]
    })
    togglePanel(h)
    choose(h, 'categories', 'estilo')
    choose(h, 'categories', 'ortografia')
    togglePanel(h)
    expect(visibleIds(h)).toEqual(['er', 'ea', 'or', 'oa'])
    togglePanel(h)
    choose(h, 'states', 'rejected')
    togglePanel(h)
    expect(visibleIds(h)).toEqual(['er', 'or'])
    togglePanel(h)
    choose(h, 'categories', 'all')
    expect(one(h.root, '.filter-panel [data-filter-group="states"][data-filter-value="rejected"]').getAttribute('aria-pressed')).toBe('true')
    togglePanel(h)
    expect(visibleIds(h)).toEqual(['er', 'or'])
    togglePanel(h)
    choose(h, 'states', 'all')
    togglePanel(h)
    expect(visibleIds(h)).toEqual(['er', 'ea', 'or', 'oa'])
  })

  it('counts each group under the other choice, shows zeroes and counts Por revisar cards as pending (S4)', async function () {
    const h = mount()
    await h.settle()
    h.push({
      phase: 'done',
      items: [
        item('e1', 'marked', 'Estilo'),
        item('e2', 'accepted', 'Estilo'),
        item('e3', 'rejected', 'Estilo'),
        item('e4', 'failed', 'Estilo'),
        item('e5', 'closed', 'Estilo'),
        item('o1', 'accepted', 'Ortografía'),
        item('u1', 'marked', 'Cohesión')
      ]
    })
    togglePanel(h)
    expect(optionsOf(h, 'categories')).toEqual([
      'Todas:7',
      'Estilo:5',
      'Puntuación:0',
      'Léxico:0',
      'Gramática:0',
      'Tipografía:0',
      'Ortografía:1'
    ])
    expect(optionsOf(h, 'states')).toEqual(['Todas:7', 'Por revisar:2', 'Aceptadas:2', 'Rechazadas:1', 'No aplicadas:2'])
    choose(h, 'states', 'rejected')
    choose(h, 'states', 'failed')
    expect(optionsOf(h, 'categories')).toEqual([
      'Todas:3',
      'Estilo:3',
      'Puntuación:0',
      'Léxico:0',
      'Gramática:0',
      'Tipografía:0',
      'Ortografía:0'
    ])
    expect(optionsOf(h, 'states')).toEqual(['Todas:7', 'Por revisar:2', 'Aceptadas:2', 'Rechazadas:1', 'No aplicadas:2'])
    choose(h, 'categories', 'estilo')
    choose(h, 'categories', 'ortografia')
    expect(optionsOf(h, 'categories')).toEqual([
      'Todas:3',
      'Estilo:3',
      'Puntuación:0',
      'Léxico:0',
      'Gramática:0',
      'Tipografía:0',
      'Ortografía:0'
    ])
    expect(optionsOf(h, 'states')).toEqual(['Todas:6', 'Por revisar:1', 'Aceptadas:2', 'Rechazadas:1', 'No aplicadas:2'])
  })

  it('filters Por revisar cards right after Todas, shows its chip and intersects it with a category (S2, S4)', async function () {
    const h = mount()
    await h.settle()
    h.push({
      phase: 'done',
      items: [
        item('e', 'marked', 'Estilo'),
        item('o', 'marked', 'Ortografía'),
        item('a', 'accepted', 'Estilo'),
        item('r', 'rejected', 'Estilo'),
        item('f', 'failed', 'Estilo')
      ]
    })
    togglePanel(h)
    expect(optionsOf(h, 'states')).toEqual(['Todas:5', 'Por revisar:2', 'Aceptadas:1', 'Rechazadas:1', 'No aplicadas:1'])
    choose(h, 'states', 'pending')
    expect(one(h.root, '.filter-panel [data-filter-group="states"][data-filter-value="pending"]').getAttribute('aria-pressed')).toBe('true')
    togglePanel(h)
    expect(visibleIds(h)).toEqual(['e', 'o'])
    expect(one(h.root, '.filter-trigger').textContent).toBe('Filtros (1)')
    expect(one<HTMLButtonElement>(h.root, '.filter-selected-row .chip-active').getAttribute('aria-label')).toBe('Quitar filtro: Por revisar')
    togglePanel(h)
    choose(h, 'categories', 'estilo')
    expect(optionsOf(h, 'states')).toEqual(['Todas:4', 'Por revisar:1', 'Aceptadas:1', 'Rechazadas:1', 'No aplicadas:1'])
    togglePanel(h)
    expect(visibleIds(h)).toEqual(['e'])
    expect(one(h.root, '.filter-trigger').textContent).toBe('Filtros (2)')
    expect(all(h.root, '.filter-selected-row .chip-active').map(function (chip) { return chip.getAttribute('aria-label') })).toEqual([
      'Quitar filtro: Estilo',
      'Quitar filtro: Por revisar'
    ])
    one<HTMLButtonElement>(h.root, '.filter-selected-row .chip-active').click()
    expect(one(h.root, '.filter-trigger').textContent).toBe('Filtros (1)')
  })

  it('shows the count on Filtros, removable chips or the default Todas, and brings Todas back after the last one (S5)', async function () {
    const h = mount()
    await h.settle()
    h.push({ phase: 'done', items: [item('a', 'marked'), item('b', 'accepted')] })
    expect(one(h.root, '.filter-trigger').textContent).toBe('Filtros')
    const fallback = one(h.root, '.filter-selected-row .chip-default')
    expect(fallback.tagName).toBe('SPAN')
    expect(fallback.textContent).toBe('Todas')
    expect(fallback.querySelector('.chip-x')).toBeNull()
    selectOnly(h, 'categories', 'estilo')
    expect(one(h.root, '.filter-trigger').textContent).toBe('Filtros (1)')
    expect(one<HTMLButtonElement>(h.root, '.filter-selected-row .chip-active').getAttribute('aria-label')).toBe('Quitar filtro: Estilo')
    one<HTMLButtonElement>(h.root, '.filter-selected-row .chip-active').click()
    expect(one(h.root, '.filter-trigger').textContent).toBe('Filtros')
    expect(one(h.root, '.filter-selected-row .chip-default').textContent).toBe('Todas')
  })

  it('keeps one row, scrolls through its viewport with arrows and fades, and adapts on resize and redraw (S6)', async function () {
    const h = mount()
    await h.settle()
    const layout: Layout = { rowWidth: 288, viewportWidth: 240, scrollWidth: 802 }
    useLayout(layout)
    h.push({ phase: 'done', items: [item('a', 'marked')] })
    togglePanel(h)
    const allCategories = ['estilo', 'puntuacion', 'lexico', 'gramatica', 'tipografia', 'ortografia']
    for (let i = 0; i < allCategories.length; i++) choose(h, 'categories', allCategories[i] as string)
    const states = ['accepted', 'rejected', 'failed']
    for (let i = 0; i < states.length; i++) choose(h, 'states', states[i] as string)
    togglePanel(h)
    const row = one(h.root, '.filter-selected-row')
    const wrap = one(h.root, '.rail-wrap')
    const viewport = one<HTMLDivElement>(h.root, '.rail-viewport')
    const prev = one<HTMLButtonElement>(h.root, '[aria-label="Filtros activos anteriores"]')
    const next = one<HTMLButtonElement>(h.root, '[aria-label="Más filtros activos"]')
    expect(row.classList.contains('has-scroll')).toBe(true)
    expect(prev.disabled).toBe(true)
    expect(next.disabled).toBe(false)
    expect(wrap.classList.contains('can-left')).toBe(false)
    expect(wrap.classList.contains('can-right')).toBe(true)
    expect(one(h.root, '.rail-track').style.marginLeft).toBe('')
    next.click()
    expect(viewport.scrollLeft).toBe(192)
    expect(prev.disabled).toBe(false)
    expect(next.disabled).toBe(false)
    expect(wrap.classList.contains('can-left')).toBe(true)
    expect(wrap.classList.contains('can-right')).toBe(true)
    next.click()
    next.click()
    expect(viewport.scrollLeft).toBe(562)
    expect(prev.disabled).toBe(false)
    expect(next.disabled).toBe(true)
    expect(wrap.classList.contains('can-left')).toBe(true)
    expect(wrap.classList.contains('can-right')).toBe(false)
    prev.click()
    expect(viewport.scrollLeft).toBe(370)
    viewport.scrollLeft = 300
    viewport.dispatchEvent(new Event('scroll'))
    expect(prev.disabled).toBe(false)
    expect(next.disabled).toBe(false)
    expect(wrap.classList.contains('can-left')).toBe(true)
    expect(wrap.classList.contains('can-right')).toBe(true)
    // Fit: no overflow, no scroll classes or enabled arrows.
    layout.rowWidth = 288
    layout.viewportWidth = 288
    layout.scrollWidth = 154
    window.dispatchEvent(new Event('resize'))
    expect(row.classList.contains('has-scroll')).toBe(false)
    expect(prev.disabled).toBe(true)
    expect(next.disabled).toBe(true)
    // Overflow again when the pane is drawn again with another width.
    layout.rowWidth = 150
    layout.viewportWidth = 102
    layout.scrollWidth = 802
    h.push({ phase: 'done', items: [item('a', 'marked')] })
    const redrawn = one(h.root, '.filter-selected-row')
    expect(redrawn.classList.contains('has-scroll')).toBe(true)
    const newViewport = one<HTMLDivElement>(h.root, '.rail-viewport')
    newViewport.scrollLeft = 300
    newViewport.dispatchEvent(new Event('scroll'))
    const focused = one<HTMLButtonElement>(h.root, '.filter-selected-row .chip-active')
    focused.focus()
    expect(document.activeElement).toBe(focused)
    h.push({ phase: 'done', items: [item('a', 'marked')] })
    const after = one<HTMLDivElement>(h.root, '.rail-viewport')
    expect(after.scrollLeft).toBe(300)
    expect(document.activeElement).toBe(one(h.root, '.filter-selected-row .chip-active'))
    expect(one(h.root, '.rail-wrap').classList.contains('can-left')).toBe(true)
  })

  it('opens the inline panel, hides the bottom row, stays open while choosing and only the button closes it (S7)', async function () {
    const h = mount()
    await h.settle()
    h.push({ phase: 'done', items: [item('a', 'marked')] })
    const trigger = one<HTMLButtonElement>(h.root, '.filter-trigger')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(trigger.getAttribute('aria-controls')).toBe('results-filter-panel')
    expect(h.root.querySelector('.filter-selected-row')).not.toBeNull()
    togglePanel(h)
    const openTrigger = one<HTMLButtonElement>(h.root, '.filter-trigger')
    expect(openTrigger.getAttribute('aria-expanded')).toBe('true')
    expect(h.root.querySelector('.filter-selected-row')).toBeNull()
    const panel = one(h.root, '#results-filter-panel')
    expect(panel.getAttribute('role')).toBe('region')
    expect(panel.getAttribute('aria-label')).toBe('Opciones de filtro')
    expect(texts(h.root, '.filter-group-label')).toEqual(['Categoría', 'Estado'])
    const clear = one<HTMLButtonElement>(h.root, '.filter-panel-foot .btn')
    expect(clear.textContent).toBe('Limpiar filtros')
    expect(clear.disabled).toBe(true)
    choose(h, 'categories', 'estilo')
    expect(one(h.root, '.filter-trigger').getAttribute('aria-expanded')).toBe('true')
    expect(one<HTMLButtonElement>(h.root, '.filter-panel-foot .btn').disabled).toBe(false)
    one<HTMLButtonElement>(h.root, '.filter-panel-foot .btn').click()
    expect(one(h.root, '.filter-trigger').getAttribute('aria-expanded')).toBe('true')
    expect(one<HTMLButtonElement>(h.root, '.filter-panel-foot .btn').disabled).toBe(true)
    togglePanel(h)
    expect(h.root.querySelector('#results-filter-panel')).toBeNull()
    expect(h.root.querySelector('.filter-selected-row')).not.toBeNull()
  })

  it('keeps the closed area at one height with 0, 1, 4 and 9 filters (S8)', async function () {
    const h = mount()
    await h.settle()
    h.push({ phase: 'done', items: [item('a', 'marked')] })
    const closed = function (): void {
      expect(all(h.root, '.filters > *').map(function (node) { return node.className })).toEqual(['filter-top-row', 'filter-selected-row'])
      expect(h.root.querySelector('.filter-panel')).toBeNull()
    }
    closed()
    expect(one(h.root, '.filter-trigger').textContent).toBe('Filtros')
    selectOnly(h, 'categories', 'estilo')
    closed()
    expect(one(h.root, '.filter-trigger').textContent).toBe('Filtros (1)')
    togglePanel(h)
    choose(h, 'categories', 'ortografia')
    choose(h, 'states', 'rejected')
    choose(h, 'states', 'failed')
    togglePanel(h)
    closed()
    expect(one(h.root, '.filter-trigger').textContent).toBe('Filtros (4)')
    togglePanel(h)
    const missingCategories = ['puntuacion', 'lexico', 'gramatica', 'tipografia']
    for (let i = 0; i < missingCategories.length; i++) choose(h, 'categories', missingCategories[i] as string)
    choose(h, 'states', 'accepted')
    togglePanel(h)
    closed()
    expect(one(h.root, '.filter-trigger').textContent).toBe('Filtros (9)')
  })

  it('keeps the bar outside the scrolling list, closed and open (S9)', async function () {
    const h = mount()
    await h.settle()
    h.push({ phase: 'done', items: [item('a', 'marked')] })
    const closedKids = all(h.root, '.results > *').map(function (node) { return node.className })
    expect(closedKids).toEqual(['filters', 'results-scroll'])
    expect(one(h.root, '.results-scroll').querySelector('.filters')).toBeNull()
    togglePanel(h)
    const openKids = all(h.root, '.results > *').map(function (node) { return node.className })
    expect(openKids).toEqual(['filters', 'results-scroll'])
    expect(one(h.root, '.results-scroll').querySelector('.filter-panel')).toBeNull()
    expect(one(h.root, '.filters').nextElementSibling).toBe(one(h.root, '.results-scroll'))
  })

  it('resets the selection only on a fresh review and clears the empty result from its button (S10)', async function () {
    const h = mount()
    await h.settle()
    const items = [item('e', 'marked', 'Estilo'), item('o', 'accepted', 'Ortografía')]
    h.push({ phase: 'done', items: items })
    selectOnly(h, 'categories', 'tipografia')
    expect(texts(h.root, '.empty-wrap .empty')).toEqual(['Sin sugerencias en este filtro.'])
    const emptyClear = one<HTMLButtonElement>(h.root, '.empty-wrap .btn')
    expect(emptyClear.textContent).toBe('Quitar filtro')
    emptyClear.click()
    expect(visibleIds(h)).toEqual(['e', 'o'])
    expect(one(h.root, '.filter-trigger').textContent).toBe('Filtros')
    selectOnly(h, 'categories', 'estilo')
    h.push({ phase: 'done', items: items })
    expect(one(h.root, '.filter-trigger').textContent).toBe('Filtros (1)')
    h.push({ phase: 'done', items: items, fresh: true })
    expect(one(h.root, '.filter-trigger').textContent).toBe('Filtros')
    expect(one(h.root, '.filter-selected-row .chip-default').textContent).toBe('Todas')
    expect(texts(h.root, '.section-title')).toEqual(['Por revisar1', 'Revisadas1'])
  })

  it('marks panel chips with aria-pressed and moves focus to the next chip after removing one (S11)', async function () {
    const h = mount()
    await h.settle()
    h.push({ phase: 'done', items: [item('e', 'marked', 'Estilo')] })
    togglePanel(h)
    const estilo = one<HTMLButtonElement>(h.root, '.filter-panel [data-filter-group="categories"][data-filter-value="estilo"]')
    expect(estilo.tagName).toBe('BUTTON')
    expect(estilo.getAttribute('aria-pressed')).toBe('false')
    estilo.click()
    expect(one(h.root, '.filter-panel [data-filter-group="categories"][data-filter-value="estilo"]').getAttribute('aria-pressed')).toBe('true')
    choose(h, 'categories', 'gramatica')
    choose(h, 'categories', 'ortografia')
    togglePanel(h)
    const chips = all(h.root, '.filter-selected-row .chip-active')
    expect(chips.map(function (chip) { return chip.getAttribute('aria-label') })).toEqual([
      'Quitar filtro: Estilo',
      'Quitar filtro: Gramática',
      'Quitar filtro: Ortografía'
    ])
    const first = chips[0] as HTMLButtonElement
    first.focus()
    first.click()
    expect(document.activeElement).toBe(all(h.root, '.filter-selected-row .chip-active')[0])
    expect((document.activeElement as HTMLElement).getAttribute('aria-label')).toBe('Quitar filtro: Gramática')
    const last = all(h.root, '.filter-selected-row .chip-active')[1] as HTMLButtonElement
    last.focus()
    last.click()
    expect((document.activeElement as HTMLElement).getAttribute('aria-label')).toBe('Quitar filtro: Gramática')
    const remaining = one<HTMLButtonElement>(h.root, '.filter-selected-row .chip-active')
    remaining.focus()
    remaining.click()
    expect(document.activeElement).toBe(one(h.root, '.filter-trigger'))
  })
})
