import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import type { InquiryReply, InquiryRequest } from '@stylistic/hub-client'
import type { Flow, FlowState } from '../../flow/flow.types'
import type { Item } from '../../domain/item/item.types'
import { createLocalPreferences } from '../../domain/preferences/preferences'
import { mountApp } from '../app/app'

/** Builds a synthetic card. */
function item(id: string, status: Item['status'] = 'marked'): Item {
  return {
    suggestion: {
      id: id, context: 'The synthetic card.', anchor: id, justification: 'Synthetic reason', category: 'Style', severity: 'high',
      type: 'track-change', suggestedText: 'new ' + id
    },
    status: status,
    tag: 'stylistic:track-change:' + id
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
  fail(error: unknown): Promise<void>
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

/** Mounts the real pane over a fake flow and a fake inquiry transport; resolves once it is ready. */
function mount(): Promise<Harness> {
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
  mountApp(root, {
    createFlow: function (onState) { h.push = onState; return flow },
    hub: function () { throw new Error('no preferences here') },
    inquiries: {
      canInquire: function () { return Promise.resolve(true) },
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
    watchSelection: function () {}
  })
  return settle().then(function () { return h })
}

/** The element the selector finds; fails the test when there is none. */
function one<T extends HTMLElement>(h: Harness, selector: string): T {
  const node = h.root.querySelector(selector)
  if (!node) throw new Error('nothing matches ' + selector)
  return node as T
}

/** The texts of the elements the selector finds. */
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

/** The question box. */
function box(h: Harness): HTMLTextAreaElement {
  return one<HTMLTextAreaElement>(h, '.inquiry textarea')
}

/** Types a question or a draft. */
function type(h: Harness, text: string): void {
  box(h).value = text
  box(h).dispatchEvent(new Event('input'))
}

/** Sends the text in the question box. */
function ask(h: Harness, text: string): Asked {
  type(h, text)
  one<HTMLButtonElement>(h, '.inquiry-composer .btn-primary').click()
  return h.asked[h.asked.length - 1] as Asked
}

/** The buttons inside the web permission prompt. */
function permissionButtons(h: Harness): HTMLButtonElement[] {
  const out: HTMLButtonElement[] = []
  const nodes = h.root.querySelectorAll('.inquiry-permission .btn')
  for (let i = 0; i < nodes.length; i++) out.push(nodes[i] as HTMLButtonElement)
  return out
}

/** A synthetic specialist source with a consulted date. */
const specialist = {
  number: 1,
  title: 'Alpha <b>Manual</b>',
  url: 'https://example.org/alpha',
  kind: 'specialist' as const,
  consultedAt: '10/03/2026'
}
/** A synthetic web source without a consulted date. */
const webPage = { number: 2, title: 'Beta Page', url: 'http://example.org/beta', kind: 'web' as const }

/** The browser opener before a test replaces it. */
const originalOpen = window.open
/** The Office global before a test replaces it. */
const originalOffice = (globalThis as { Office?: unknown }).Office

beforeEach(function () {
  ;(window as unknown as { requestAnimationFrame: unknown }).requestAnimationFrame = function () { return 0 }
})

afterEach(function () {
  document.body.innerHTML = ''
  window.open = originalOpen
  if (originalOffice === undefined) delete (globalThis as { Office?: unknown }).Office
  else (globalThis as { Office?: unknown }).Office = originalOffice
})

describe('citations and sources', () => {
  it('turns only cited sources into buttons, opens the collapsed list and focuses the chosen source', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      return pending.answer({
        threadId: 't1',
        answer: 'Alpha [1], Beta [2], missing [9] and <b>plain</b>.',
        sources: [specialist, webPage],
        activity: [{
          tool: 'search_rae', query: 'synthetic', outcome: 'ok', durationMs: 12
        }, {
          tool: 'search_web', query: 'synthetic', outcome: 'error', durationMs: 8
        }]
      }).then(function () {
        const cites = h.root.querySelectorAll('button.inquiry-cite')
        expect(cites.length).toBe(2)
        expect(texts(h, '.inquiry-cite')).toEqual(['[1]', '[2]'])
        expect((cites[0] as HTMLElement).getAttribute('aria-label')).toBe('Ver fuente 1: Alpha <b>Manual</b>')
        expect((cites[1] as HTMLElement).getAttribute('aria-label')).toBe('Ver fuente 2: Beta Page')
        expect(one(h, '.inquiry-answer').textContent).toContain('[9]')
        expect(one(h, '.inquiry-answer').querySelector('b')).toBeNull()
        const toggle = one<HTMLButtonElement>(h, '.inquiry-sources-toggle')
        expect(toggle.textContent).toBe('Fuentes (2)')
        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        const list = one(h, '.inquiry-sources-list')
        expect(toggle.getAttribute('aria-controls')).toBe(list.id)
        expect(list.hidden).toBe(true)
        ;(cites[1] as HTMLButtonElement).click()
        expect(toggle.getAttribute('aria-expanded')).toBe('true')
        expect(list.hidden).toBe(false)
        const sources = h.root.querySelectorAll('.inquiry-source')
        expect(sources.length).toBe(2)
        expect(document.activeElement).toBe(sources[1])
        expect(texts(h, '.inquiry-source-number')).toEqual(['[1]', '[2]'])
        expect(texts(h, '.inquiry-source-title')).toEqual(['Alpha <b>Manual</b>', 'Beta Page'])
        expect(texts(h, '.inquiry-source-kind')).toEqual(['Fuente especializada', 'Página web'])
        expect(texts(h, '.inquiry-source-date')).toEqual(['Consultada: 10/03/2026'])
        expect(texts(h, '.inquiry-source .btn')).toEqual(['Ver original', 'Ver original'])
        expect(one(h, '.inquiry-source-title').querySelector('b')).toBeNull()
        toggle.click()
        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        expect(list.hidden).toBe(true)
      })
    })
  })

  it('opens an http or https original outside the pane and refuses any other link', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      return pending.answer({
        threadId: 't1',
        answer: 'Links [1][2][3].',
        sources: [
          specialist,
          { number: 2, title: 'Unsafe', url: 'javascript:alert(1)', kind: 'web' },
          { number: 3, title: 'Other', url: 'http://example.org/other', kind: 'web' }
        ],
        activity: []
      }).then(function () {
        one<HTMLButtonElement>(h, '.inquiry-sources-toggle').click()
        const originals = h.root.querySelectorAll<HTMLButtonElement>('.inquiry-source .btn')
        const openBrowserWindow = vi.fn()
        ;(globalThis as { Office?: unknown }).Office = { context: { ui: { openBrowserWindow: openBrowserWindow } } }
        originals[0]?.click()
        expect(openBrowserWindow).toHaveBeenCalledWith('https://example.org/alpha')
        originals[1]?.click()
        expect(openBrowserWindow).toHaveBeenCalledTimes(1)
        delete (globalThis as { Office?: unknown }).Office
        const opened = vi.fn()
        window.open = opened as unknown as typeof window.open
        originals[2]?.click()
        expect(opened).toHaveBeenCalledWith('http://example.org/other', '_blank', 'noopener')
      })
    })
  })
})

describe('activity', () => {
  it('starts collapsed and lists the labels of every tool, with failures visible as text', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      return pending.answer({
        threadId: 't1',
        answer: 'Plain answer.',
        activity: [
          { tool: 'search_rae', query: 'synthetic', outcome: 'ok', durationMs: 12 },
          { tool: 'search_web', query: 'synthetic', outcome: 'error', durationMs: 8 }
        ]
      }).then(function () {
        const toggle = one<HTMLButtonElement>(h, '.inquiry-activity-toggle')
        expect(toggle.textContent).toBe('Actividad (2)')
        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        const list = one(h, '.inquiry-activity-list')
        expect(toggle.getAttribute('aria-controls')).toBe(list.id)
        expect(list.hidden).toBe(true)
        toggle.focus()
        toggle.click()
        expect(toggle.getAttribute('aria-expanded')).toBe('true')
        expect(list.hidden).toBe(false)
        expect(document.activeElement).toBe(toggle)
        expect(texts(h, '.inquiry-activity-line')).toEqual([
          'Buscó «synthetic» en la RAE',
          'No se pudo completar: buscar «synthetic» en la web'
        ])
        expect(one(h, '.inquiry-activity-line-failed').textContent).toBe('No se pudo completar: buscar «synthetic» en la web')
      })
    })
  })
})

describe('the web permission', () => {
  it('appears after the last answer, hides on No buscar with focus kept, and leaves the draft alone', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      return pending.answer({
        threadId: 't1',
        answer: 'Answer [1].',
        sources: [specialist],
        activity: [],
        webSuggested: true
      }).then(function () {
        expect(texts(h, '.inquiry-permission-text')).toEqual(['¿Quieres que busque en la web?'])
        expect(texts(h, '.inquiry-permission-note')).toEqual(['El permiso vale solo para esta pregunta. La búsqueda se envía a Exa.'])
        expect(texts(h, '.inquiry-permission .btn')).toEqual(['Buscar en la web', 'No buscar'])
        expect(permissionButtons(h).map(function (button) { return button.className })).toEqual(['btn', 'btn'])
        type(h, 'Kept draft')
        permissionButtons(h)[1]?.click()
        expect(h.root.querySelector('.inquiry-permission')).toBeNull()
        expect(h.asked.length).toBe(1)
        expect(box(h).value).toBe('Kept draft')
        expect(document.activeElement).toBe(box(h))
      })
    })
  })

  it('repeats the question with allowWeb, shows the pending state without touching the draft, and recovers after a failure', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      return pending.answer({
        threadId: 't1',
        answer: 'Answer [1].',
        sources: [specialist],
        activity: [],
        webSuggested: true
      }).then(function () {
        type(h, ' Keep me ')
        permissionButtons(h)[0]?.click()
        expect(h.asked.length).toBe(2)
        expect((h.asked[1] as Asked).body).toStrictEqual({ threadId: 't1', question: 'Synthetic question?', allowWeb: true })
        expect(h.root.querySelector('.inquiry-permission')).toBeNull()
        expect(texts(h, '.inquiry-wait')).toEqual(['Esperando la respuesta…'])
        expect(texts(h, '.inquiry-mine')).toEqual(['Tú: Synthetic question?'])
        expect(box(h).value).toBe(' Keep me ')
        expect(box(h).readOnly).toBe(true)
        expect(document.activeElement).toBe(box(h))
        return (h.asked[1] as Asked).fail({ code: 'no_model' })
      }).then(function () {
        expect(texts(h, '.inquiry-error[role="alert"]')).toEqual(['Selecciona un modelo para las consultas en Stylistic Hub.'])
        expect(texts(h, '.inquiry-wait')).toEqual([])
        expect(box(h).value).toBe(' Keep me ')
        expect(box(h).readOnly).toBe(false)
        expect(h.root.querySelector('.inquiry-permission')).not.toBeNull()
        permissionButtons(h)[0]?.click()
        expect(h.asked.length).toBe(3)
        expect((h.asked[2] as Asked).body).toStrictEqual({ threadId: 't1', question: 'Synthetic question?', allowWeb: true })
        return (h.asked[2] as Asked).answer({
          threadId: 't1',
          answer: 'Web answer [2].',
          sources: [webPage],
          activity: [{ tool: 'search_web', query: 'synthetic', outcome: 'ok', durationMs: 8 }]
        })
      }).then(function () {
        expect(texts(h, '.inquiry-allowed')).toEqual(['Permitiste buscar en la web para esta pregunta.'])
        expect(texts(h, '.inquiry-mine')).toEqual(['Tú: Synthetic question?'])
        expect(texts(h, '.inquiry-activity-line')).toContain('Buscó «synthetic» en la web')
        expect(h.root.textContent).toContain('Web answer [2].')
        expect(h.root.querySelector('.inquiry-permission')).toBeNull()
        expect(h.root.querySelector('.inquiry-wait')).toBeNull()
        expect(box(h).value).toBe(' Keep me ')
        expect(box(h).readOnly).toBe(false)
        expect(document.activeElement).toBe(box(h))
      })
    })
  })

  it('hides the prompt while another question is on its way', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      return pending.answer({
        threadId: 't1',
        answer: 'Answer.',
        activity: [],
        webSuggested: true
      }).then(function () {
        expect(h.root.querySelector('.inquiry-permission')).not.toBeNull()
        ask(h, 'Another question?')
        expect(h.root.querySelector('.inquiry-permission')).toBeNull()
        expect((h.asked[1] as Asked).body).toMatchObject({ threadId: 't1', question: 'Another question?' })
      })
    })
  })
})

describe('a reply without sources or activity', () => {
  it('looks as it did before', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      return pending.answer({ threadId: 't1', answer: 'Plain <u>answer</u>.' }).then(function () {
        const answer = one(h, '.inquiry-answer')
        expect(answer.textContent).toBe('Plain <u>answer</u>.')
        expect(answer.children.length).toBe(0)
        expect(h.root.querySelector('.inquiry-sources')).toBeNull()
        expect(h.root.querySelector('.inquiry-activity')).toBeNull()
        expect(h.root.querySelector('.inquiry-permission')).toBeNull()
        expect(h.root.querySelector('.inquiry-allowed')).toBeNull()
      })
    })
  })
})

describe('focus through redraws', () => {
  it('keeps focus on an old citation while a later answer redraws the end of the log', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      open(h, 'a')
      const first = ask(h, 'First question?')
      return first.answer({
        threadId: 't1',
        answer: 'First answer [1].',
        sources: [specialist],
        activity: []
      }).then(function () {
        const cite = one<HTMLButtonElement>(h, '.inquiry-cite')
        const second = ask(h, 'Second question?')
        cite.focus()
        return second.answer({ threadId: 't1', answer: 'Second answer.' })
      }).then(function () {
        expect(document.activeElement).toBe(one(h, '.inquiry-cite'))
      })
    })
  })
})

describe('emphasis in answers', () => {
  it('renders bold and italic marks and bare tags as strong and em nodes, with citations inside', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      return pending.answer({
        threadId: 't1',
        answer: '**Fuerte [1]** y *énfasis* y <B>otra</B> y <strong><em>ambas</em></strong> y <em>más</em>.',
        sources: [specialist],
        activity: []
      }).then(function () {
        const answer = one(h, '.inquiry-answer')
        expect(answer.querySelector('strong .inquiry-cite')).not.toBeNull()
        const sources = answer.querySelector('.inquiry-sources')
        if (sources && sources.parentNode) sources.parentNode.removeChild(sources)
        expect(answer.textContent).toBe('Fuerte [1] y énfasis y otra y ambas y más.')
        expect(texts(h, '.inquiry-answer strong')).toEqual(['Fuerte ', '[1]', 'otra', 'ambas'])
        expect(texts(h, '.inquiry-answer em')).toEqual(['énfasis', 'ambas', 'más'])
      })
    })
  })

  it('keeps executable or unknown tags as visible text without creating elements', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      const text = '<img src=x onerror=alert(1)> <b onclick=alert(1)>texto</b> <script>alert(1)</script>'
      return pending.answer({ threadId: 't1', answer: text, activity: [] }).then(function () {
        const answer = one(h, '.inquiry-answer')
        expect(answer.textContent).toBe(text)
        expect(answer.querySelector('img, script, b, strong, em')).toBeNull()
        expect(answer.children.length).toBe(0)
      })
    })
  })
})

describe('the stylesheet', () => {
  it('avoids the CSS Internet Explorer 11 lacks and lets the inquiry blocks wrap in a 280 px pane', () => {
    const css = readFileSync('src/taskpane/taskpane.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).not.toMatch(/display\s*:\s*grid|gap\s*:|:focus-visible/)
    const sourceMain = /\.inquiry-source-main\s*\{([^}]*)\}/.exec(css)
    expect(sourceMain).not.toBeNull()
    expect((sourceMain as RegExpExecArray)[1]).toContain('min-width: 0')
    expect((sourceMain as RegExpExecArray)[1]).toContain('overflow-wrap: break-word')
    expect((sourceMain as RegExpExecArray)[1]).toContain('flex-direction: column')
    const permissionActions = /\.inquiry-permission-actions\s*\{([^}]*)\}/.exec(css)
    expect(permissionActions).not.toBeNull()
    expect((permissionActions as RegExpExecArray)[1]).toContain('flex-wrap: wrap')
    expect(css).toMatch(/\.inquiry-toggle:after,\s*\.inquiry-activity-toggle:after,\s*\.inquiry-sources-toggle:after\s*\{/)
    const rows = /\.inquiry-activity-toggle, \.inquiry-sources-toggle \{([^}]*)\}/.exec(css)
    expect(rows).not.toBeNull()
    expect((rows as RegExpExecArray)[1]).toContain('background: transparent')
    expect((rows as RegExpExecArray)[1]).toContain('padding: var(--space-6) 24px var(--space-6) 0')
    expect((rows as RegExpExecArray)[1]).toContain('font-size: var(--font-size-body)')
    expect((rows as RegExpExecArray)[1]).toContain('line-height: var(--line-height-body)')
    const toggle = /\.inquiry-toggle \{([^}]*)\}/.exec(css)
    expect(toggle).not.toBeNull()
    expect((toggle as RegExpExecArray)[1]).toContain('font-size: var(--font-size-body)')
    expect((toggle as RegExpExecArray)[1]).toContain('line-height: var(--line-height-body)')
    const allowed = /\n\.inquiry-allowed \{([^}]*)\}/.exec(css)
    expect(allowed).not.toBeNull()
    expect((allowed as RegExpExecArray)[1]).toContain('font-size: var(--font-size-body)')
    expect((allowed as RegExpExecArray)[1]).toContain('line-height: var(--line-height-body)')
    expect((allowed as RegExpExecArray)[1]).toContain('margin: 0 0 var(--space-12) 0')
    const activity = /\n\.inquiry-activity \{([^}]*)\}/.exec(css)
    expect(activity).not.toBeNull()
    expect((activity as RegExpExecArray)[1]).toContain('margin-bottom: var(--space-12)')
    const sources = /\n\.inquiry-sources \{([^}]*)\}/.exec(css)
    expect(sources).not.toBeNull()
    expect((sources as RegExpExecArray)[1]).toContain('margin-top: var(--space-12)')
    expect((sources as RegExpExecArray)[1]).toContain('border-top: 1px solid var(--color-stroke-quiet)')
    expect((sources as RegExpExecArray)[1]).toContain('border-bottom: 1px solid var(--color-stroke-quiet)')
    const mine = /\.inquiry-mine \{([^}]*)\}/.exec(css)
    expect(mine).not.toBeNull()
    expect((mine as RegExpExecArray)[1]).toContain('display: table')
    expect((mine as RegExpExecArray)[1]).toContain('max-width: 88%')
    expect((mine as RegExpExecArray)[1]).toContain('margin: 0 0 var(--space-16) auto')
    expect((mine as RegExpExecArray)[1]).toContain('box-sizing: border-box')
    const label = /\.inquiry-composer \.field-label \{([^}]*)\}/.exec(css)
    expect(label).not.toBeNull()
    expect((label as RegExpExecArray)[1]).toContain('font-size: var(--font-size-body)')
    expect((label as RegExpExecArray)[1]).toContain('line-height: var(--line-height-body)')
    expect((label as RegExpExecArray)[1]).toContain('font-weight: 400')
    const inquiryWidth = /\.view > \.inquiry \{([^}]*)\}/.exec(css)
    expect(inquiryWidth).not.toBeNull()
    expect((inquiryWidth as RegExpExecArray)[1]).toContain('max-width: none')
    const sourceKindDate = /\.inquiry-source-kind, \.inquiry-source-date \{([^}]*)\}/.exec(css)
    expect(sourceKindDate).not.toBeNull()
    expect((sourceKindDate as RegExpExecArray)[1]).toContain('color: var(--color-text-secondary)')
    const selected = /\.inquiry-source\[aria-current="true"\] \{([^}]*)\}/.exec(css)
    expect(selected).not.toBeNull()
    expect((selected as RegExpExecArray)[1]).toContain('background: var(--color-brand-tint)')
    const source = /\n\.inquiry-source \{([^}]*)\}/.exec(css)
    expect(source).not.toBeNull()
    expect((source as RegExpExecArray)[1]).toContain('padding: var(--space-4)')
    expect((source as RegExpExecArray)[1]).not.toContain('border: 1px solid transparent')
    expect(css).not.toMatch(/\.inquiry-source:focus\s*\{/)
    const sourceGap = /\.inquiry-source \+ \.inquiry-source \{([^}]*)\}/.exec(css)
    expect(sourceGap).not.toBeNull()
    expect((sourceGap as RegExpExecArray)[1]).toContain('margin-top: var(--space-4)')
    const sourceButtonFocus = /\.inquiry-source-main \.btn:focus \{([^}]*)\}/.exec(css)
    expect(sourceButtonFocus).not.toBeNull()
    expect((sourceButtonFocus as RegExpExecArray)[1]).toContain('box-shadow: var(--ring-focus)')
    const permission = /\n\.inquiry-permission \{([^}]*)\}/.exec(css)
    expect(permission).not.toBeNull()
    expect((permission as RegExpExecArray)[1]).not.toContain('padding-top')
    expect((permission as RegExpExecArray)[1]).not.toContain('border-top')
    const permissionText = /\.inquiry-permission-text \{([^}]*)\}/.exec(css)
    expect(permissionText).not.toBeNull()
    expect((permissionText as RegExpExecArray)[1]).toContain('margin: 0 0 var(--space-8) 0')
    const permissionButtons = /\.inquiry-permission-actions \.btn \{([^}]*)\}/.exec(css)
    expect(permissionButtons).not.toBeNull()
    expect((permissionButtons as RegExpExecArray)[1]).toContain('var(--space-8)')
    const permissionNote = /\.inquiry-permission-note \{([^}]*)\}/.exec(css)
    expect(permissionNote).not.toBeNull()
    expect((permissionNote as RegExpExecArray)[1]).toContain('margin: 0')
    const original = /\.inquiry-source-main \.btn \{([^}]*)\}/.exec(css)
    expect(original).not.toBeNull()
    expect((original as RegExpExecArray)[1]).toContain('color: var(--color-brand-foreground)')
    expect((original as RegExpExecArray)[1]).toContain('text-decoration: underline')
    expect((original as RegExpExecArray)[1]).toContain('margin-top: var(--space-2)')
    expect((original as RegExpExecArray)[1]).toContain('min-height: 0')
    expect((original as RegExpExecArray)[1]).toContain('align-self: flex-start')
    const cite = /\.inquiry-cite \{([^}]*)\}/.exec(css)
    expect(cite).not.toBeNull()
    expect((cite as RegExpExecArray)[1]).toContain('padding: 0')
    expect((cite as RegExpExecArray)[1]).toContain('margin: 0')
    expect(css).toMatch(/\.inquiry-cite:after\s*\{[^}]*left: -4px[^}]*right: -4px/)
  })
})
