import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { InquiryReply, InquiryRequest } from '@stylistic/hub-client'
import type { InquiryStep } from '@stylistic/core'
import type { Flow, FlowState } from '../../flow/flow.types'
import type { Item } from '../../domain/item/item.types'
import { createLocalPreferences } from '../../domain/preferences/preferences'
import { mountApp } from '../app/app'

/** Builds a synthetic card. */
function item(id: string, status: Item['status'] = 'marked'): Item {
  return {
    suggestion: {
      id: id, context: 'The a ship.', anchor: 'a', justification: 'Why a', category: 'Style', severity: 'high',
      type: 'track-change', suggestedText: 'new a'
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
  asked: Asked[]
}
/** Lets the pending promises finish. */
function settle(): Promise<void> { return new Promise<void>(function (resolve) { setTimeout(resolve, 0) }) }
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
/** A synthetic specialist source with a literal excerpt. */
const specialist = {
  number: 1,
  title: 'Alpha <b>Manual</b>',
  url: 'https://example.org/alpha',
  kind: 'specialist' as const,
  consultedAt: '10/03/2026',
  excerpt: 'Literal *texto* y **fuente** de la *sintética*.'
}
/** A synthetic web source without a consulted date. */
const webPage = { number: 2, title: 'Beta Page', url: 'http://example.org/beta', kind: 'web' as const }
/** Two finished steps and a total time. */
const steps: InquiryStep[] = [
  { kind: 'read_card', state: 'ok', durationMs: 200 },
  { kind: 'search_rae', state: 'ok', durationMs: 1400, query: 'synthetic', result: '2 resultados' }
]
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
  it('draws paragraphs, marks the citation, its passage and its source, and goes back to the passage', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () {
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      return pending.answer({
        threadId: 't1',
        answer: 'Alpha [1], Beta [2], missing [9] and <b>plain</b>.',
        sources: [specialist, webPage],
        steps: steps,
        elapsedMs: 1600
      }).then(function () {
        expect(texts(h, '.answer .cited')).toEqual(['Alpha[1], Beta[2], missing [9] and plain.'])
        const cites = h.root.querySelectorAll('button.cite')
        expect(cites.length).toBe(2)
        expect(texts(h, '.inquiry-cite')).toEqual(['[1]', '[2]'])
        expect((cites[0] as HTMLElement).getAttribute('aria-label')).toBe('Ver fuente 1: Alpha <b>Manual</b>')
        expect((cites[1] as HTMLElement).getAttribute('aria-label')).toBe('Ver fuente 2: Beta Page')
        expect(one(h, '.inquiry-answer').querySelector('b')).toBeNull()
        expect(one(h, '.answer .cited').textContent).toContain('[9]')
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
        expect((cites[1] as HTMLElement).getAttribute('aria-current')).toBe('true')
        expect(cites[0]?.hasAttribute('aria-current')).toBe(false)
        expect(one(h, '.claim.selected').textContent).toContain('[2]')
        expect((sources[1] as HTMLElement).className).toContain('selected')
        expect(texts(h, '.inquiry-source-number')).toEqual(['[1]', '[2]'])
        expect(texts(h, '.inquiry-source-title')).toEqual(['Alpha <b>Manual</b>', 'Beta Page'])
        expect(texts(h, '.inquiry-source-kind')).toEqual(['Fuente especializada · Consultada 10/03/2026', 'Página web'])
        expect(one(h, '.inquiry-source-excerpt').innerHTML).toBe('Literal <em>texto</em> y <strong>fuente</strong> de la <em>sintética</em>.')
        expect(texts(h, '.inquiry-source-back')).toEqual(['Volver al pasaje', 'Volver al pasaje'])
        expect(one(h, '.inquiry-source-back').className).not.toContain('btn-subtle')
        expect(one(h, '.inquiry-source-original').className).toContain('btn-subtle')
        expect(texts(h, '.inquiry-source-original')).toEqual(['Ver original', 'Ver original'])
        expect(one(h, '.inquiry-source-title').querySelector('b')).toBeNull()
        ;(one<HTMLButtonElement>(h, '.inquiry-source-back')).click()
        expect(document.activeElement).toBe(cites[0])
        ;(cites[0] as HTMLButtonElement).click()
        expect(cites[0]?.getAttribute('aria-current')).toBe('true')
        expect(one(h, '.claim.selected').textContent).toContain('[1]')
        expect((sources[0] as HTMLElement).className).toContain('selected')
        toggle.click()
        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        expect(list.hidden).toBe(true)
      })
      })
    })
  })
  it('opens an http or https original outside the pane and refuses any other link', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () {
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
        steps: []
      }).then(function () {
        one<HTMLButtonElement>(h, '.inquiry-sources-toggle').click()
        const originals = h.root.querySelectorAll<HTMLButtonElement>('.inquiry-source-original')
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
})
describe('activity', () => {
  it('folds the finished steps into a summary line that opens the list, and each step opens its detail', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () {
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      return pending.answer({
        threadId: 't1',
        answer: 'Plain answer [1].',
        sources: [specialist],
        steps: steps,
        elapsedMs: 1600
      }).then(function () {
        expect(one(h, '.answer-head .avatar svg').getAttribute('viewBox')).toBe('0 0 24 24')
        const toggle = one<HTMLButtonElement>(h, '.inquiry-activity .summary')
        expect(toggle.textContent).toBe('Consultó 1 fuente · 1,6 s')
        expect(toggle.firstElementChild?.getAttribute('class')).toBe('icon check')
        expect(toggle.lastElementChild?.getAttribute('class')).toBe('chevron')
        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        const list = one(h, '.inquiry-steps')
        expect(toggle.getAttribute('aria-controls')).toBe(list.id)
        expect(list.hidden).toBe(true)
        toggle.focus()
        toggle.click()
        expect(toggle.getAttribute('aria-expanded')).toBe('true')
        expect(list.hidden).toBe(false)
        expect(document.activeElement).toBe(toggle)
        const lines = h.root.querySelectorAll<HTMLButtonElement>('.inquiry-steps .step-line')
        expect(lines.length).toBe(2)
        expect(lines[0]?.textContent).toBe('Leyó la corrección · 0,2 s')
        expect(lines[1]?.textContent).toBe('Buscó «synthetic» en la RAE · 1,4 s')
        expect(lines[1]?.querySelectorAll('svg').length).toBe(2)
        expect(lines[1]?.querySelector('.check')).not.toBeNull()
        expect(lines[1]?.querySelector('.chevron')).not.toBeNull()
        lines[1]?.click()
        expect(lines[1]?.getAttribute('aria-expanded')).toBe('true')
        const detailTwo = document.getElementById(lines[1]?.getAttribute('aria-controls') || '') as HTMLElement
        expect(detailTwo.hidden).toBe(false)
        expect(detailTwo.children.length).toBe(2)
        for (let i = 0; i < detailTwo.children.length; i++) {
          expect(detailTwo.children[i]?.className).toContain('step-detail-pair')
          expect(detailTwo.children[i]?.querySelectorAll('dt').length).toBe(1)
          expect(detailTwo.children[i]?.querySelectorAll('dd').length).toBe(1)
        }
        expect(texts(h, '#' + detailTwo.id + ' dt')).toEqual(['Búsqueda', 'Resultado'])
        expect(texts(h, '#' + detailTwo.id + ' dd')).toEqual(['synthetic', '2 resultados'])
        lines[0]?.click()
        const detailOne = document.getElementById(lines[0]?.getAttribute('aria-controls') || '') as HTMLElement
        expect(detailOne.hidden).toBe(false)
        expect(texts(h, '#' + detailOne.id + ' dt')).toEqual(['Datos usados'])
        expect(detailOne.querySelectorAll('dt').length).toBeGreaterThan(0)
        expect(detailOne.querySelectorAll('dd').length).toBe(detailOne.querySelectorAll('dt').length)
      })
      })
    })
  })
  it('maps an older reply with activity into step lines and shows the RAE summary with no citations', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () {
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      return pending.answer({
        threadId: 't1',
        answer: 'Plain answer.',
        activity: [
          { tool: 'search_rae', query: 'synthetic', outcome: 'ok', durationMs: 1400 },
          { tool: 'search_web', query: 'synthetic', outcome: 'error', durationMs: 8 }
        ]
      }).then(function () {
        const toggle = one<HTMLButtonElement>(h, '.inquiry-activity .summary')
        expect(toggle.textContent).toBe('Consultó la RAE · Sin citas · 1,4 s')
        toggle.click()
        const lines = h.root.querySelectorAll('.inquiry-steps .step-line')
        expect(lines.length).toBe(2)
        expect(lines[0]?.textContent).toBe('Buscó «synthetic» en la RAE · 1,4 s')
        expect(lines[1]?.textContent).toBe('No se pudo completar: buscar «synthetic» en la web · 0,0 s')
      })
      })
    })
  })
})
describe('the web permission', () => {
  it('shows the question, both buttons with the globe icon and the note, hides on No buscar and keeps the draft', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () {
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      return pending.answer({
        threadId: 't1',
        answer: 'Answer [1].',
        sources: [specialist],
        steps: steps,
        webSuggested: true
      }).then(function () {
        expect(texts(h, '.inquiry-permission-text')).toEqual(['¿Quieres que busque en la web?'])
        expect(texts(h, '.inquiry-permission-note')).toEqual(['El permiso vale solo para esta pregunta.'])
        expect(texts(h, '.inquiry-permission .btn')).toEqual(['Buscar en la web', 'No buscar'])
        expect(permissionButtons(h).map(function (button) { return button.className })).toEqual(['btn inquiry-permission-allow', 'btn inquiry-permission-decline'])
        expect(permissionButtons(h)[0]?.querySelectorAll('svg').length).toBe(1)
        expect(permissionButtons(h)[1]?.querySelectorAll('svg').length).toBe(0)
        expect(one(h, '.answer > .permission')).toBeDefined()
        type(h, 'Kept draft')
        permissionButtons(h)[1]?.click()
        expect(h.root.querySelector('.inquiry-permission')).toBeNull()
        expect(h.asked.length).toBe(1)
        expect(box(h).value).toBe('Kept draft')
        expect(document.activeElement).toBe(box(h))
        const answers = h.root.querySelectorAll('.inquiry-answer')
        const declined = answers[answers.length - 1] as HTMLElement
        expect(declined.querySelector('.inquiry-web-declined')?.textContent).toBe('No se buscó en la web')
        expect(declined.querySelector('.inquiry-web-declined .dismiss')).not.toBeNull()
        expect(declined.querySelector('.cited')?.textContent).toBe('De acuerdo. Me quedo con las fuentes de confianza.')
        expect(texts(h, '.inquiry-mine')).toEqual(['Tú: Synthetic question?'])
        expect(one(h, '.inquiry-status').textContent).toBe('No se buscó en la web.')
      })
      })
    })
  })
  it('repeats the question with allowWeb, shows the pending state without touching the draft, and recovers after a failure', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () {
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      return pending.answer({
        threadId: 't1',
        answer: 'Answer [1].',
        sources: [specialist],
        steps: steps,
        webSuggested: true
      }).then(function () {
        type(h, ' Keep me ')
        permissionButtons(h)[0]?.click()
        expect(h.asked.length).toBe(2)
        expect((h.asked[1] as Asked).body).toStrictEqual({ threadId: 't1', question: 'Synthetic question?', allowWeb: true })
        expect(h.root.querySelector('.inquiry-permission')).toBeNull()
        expect(texts(h, '.step-line.live .live-label')).toEqual(['Escribiendo la respuesta…'])
        expect(texts(h, '.inquiry-mine')).toEqual(['Tú: Synthetic question?'])
        expect(box(h).value).toBe(' Keep me ')
        expect(box(h).readOnly).toBe(false)
        expect(document.activeElement).toBe(box(h))
        expect(h.root.querySelector('[aria-label="Detener respuesta"]')).not.toBeNull()
        return (h.asked[1] as Asked).fail({ code: 'no_model' })
      }).then(function () {
        expect(texts(h, '.notice .notice-title')).toEqual(['Selecciona un modelo para las consultas en Stylistic Hub.'])
        expect(h.root.querySelector('.inquiry-error')).toBeNull()
        expect(texts(h, '.step-line.live')).toEqual([])
        expect(box(h).value).toBe(' Keep me ')
        expect(box(h).readOnly).toBe(false)
        expect(h.root.querySelector('.inquiry-permission')).toBeNull()
        expect(texts(h, '.inquiry-allowed')).toEqual(['Permitiste buscar en la web para esta pregunta.'])
        one<HTMLButtonElement>(h, '.notice [data-notice-action="retry"]').click()
        expect(h.asked.length).toBe(3)
        expect((h.asked[2] as Asked).body).toStrictEqual({ threadId: 't1', question: 'Synthetic question?', allowWeb: true })
        return (h.asked[2] as Asked).answer({
          threadId: 't1',
          answer: 'Web answer [2].',
          sources: [webPage],
          steps: [{ kind: 'search_web', state: 'ok', durationMs: 800, query: 'synthetic' }]
        })
      }).then(function () {
        expect(texts(h, '.inquiry-allowed')).toEqual(['Permitiste buscar en la web para esta pregunta.'])
        expect(texts(h, '.inquiry-mine')).toEqual(['Tú: Synthetic question?'])
        const summaries = h.root.querySelectorAll<HTMLButtonElement>('.inquiry-activity .summary')
        const toggle = summaries[summaries.length - 1] as HTMLButtonElement
        expect(toggle.textContent).toBe('Consultó 1 fuente · 0,8 s')
        toggle.click()
        expect(texts(h, '.inquiry-steps .step-line')).toContain('Buscó «synthetic» en la web · 0,8 s')
        expect(h.root.textContent).toContain('Web answer')
        expect(h.root.querySelector('.inquiry-permission')).toBeNull()
        expect(h.root.querySelector('.step-line.live')).toBeNull()
        expect(box(h).value).toBe(' Keep me ')
        expect(box(h).readOnly).toBe(false)
        expect(document.activeElement).toBe(box(h))
      })
      })
    })
  })
  it('hides the prompt while another question is on its way', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () {
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      return pending.answer({
        threadId: 't1',
        answer: 'Answer.',
        steps: [],
        webSuggested: true
      }).then(function () {
        expect(h.root.querySelector('.inquiry-permission')).not.toBeNull()
        ask(h, 'Another question?')
        expect(h.root.querySelector('.inquiry-permission')).toBeNull()
        expect(one(h, '.inquiry-web-skipped').textContent).toBe('Seguiste sin buscar en la web.')
        expect((h.asked[1] as Asked).body).toMatchObject({ threadId: 't1', question: 'Another question?' })
      })
      })
    })
  })
})
describe('a reply without sources or activity', () => {
  it('still shows the answer text in paragraphs with the avatar and no activity list', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () {
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      return pending.answer({ threadId: 't1', answer: 'Plain <u>answer</u>.' }).then(function () {
        const answer = one(h, '.inquiry-answer')
        expect(texts(h, '.answer .cited')).toEqual(['Plain <u>answer</u>.'])
        expect(answer.querySelector('u')).toBeNull()
        expect(answer.querySelector('.answer-head .avatar')).not.toBeNull()
        expect(h.root.querySelector('.inquiry-sources')).toBeNull()
        expect(h.root.querySelector('.inquiry-activity .summary')).toBeNull()
        expect(h.root.querySelector('.inquiry-permission')).toBeNull()
        expect(h.root.querySelector('.inquiry-allowed')).toBeNull()
      })
      })
    })
  })
})
describe('focus through redraws', () => {
  it('keeps focus on an old citation while a later answer redraws the end of the log', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () {
      open(h, 'a')
      const first = ask(h, 'First question?')
      return first.answer({
        threadId: 't1',
        answer: 'First answer [1].',
        sources: [specialist],
        steps: []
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
})
describe('emphasis in answers', () => {
  it('renders bold and italic marks and bare tags as strong and em nodes, with citations inside', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () {
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      return pending.answer({
        threadId: 't1',
        answer: '**Fuerte [1]** y *énfasis* y <B>otra</B> y <strong><em>ambas</em></strong> y <em>más</em>.',
        sources: [specialist],
        steps: []
      }).then(function () {
        const answer = one(h, '.inquiry-answer')
        expect(answer.querySelector('strong .inquiry-cite')).not.toBeNull()
        const sources = answer.querySelector('.inquiry-sources')
        if (sources && sources.parentNode) sources.parentNode.removeChild(sources)
        expect(answer.textContent).toBe('Fuerte[1] y énfasis y otra y ambas y más.')
        expect(texts(h, '.inquiry-answer strong')).toEqual(['Fuerte', '[1]', 'otra', 'ambas'])
        expect(answer.querySelector('.keep .inquiry-cite')).not.toBeNull()
        expect(texts(h, '.inquiry-answer em')).toEqual(['énfasis', 'ambas', 'más'])
      })
      })
    })
  })
  it('keeps executable or unknown tags as visible text without creating elements', () => {
    return mount().then(function (h) {
      h.push(review(item('a')))
      return settle().then(function () {
      open(h, 'a')
      const pending = ask(h, 'Synthetic question?')
      const text = '<img src=x onerror=alert(1)> <b onclick=alert(1)>texto</b> <script>alert(1)</script>'
      return pending.answer({ threadId: 't1', answer: text, steps: [] }).then(function () {
        const answer = one(h, '.inquiry-answer')
        expect(texts(h, '.answer .cited')).toEqual([text])
        expect(answer.querySelector('img, script, b, strong, em')).toBeNull()
      })
      })
    })
  })
})