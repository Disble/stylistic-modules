import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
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

beforeEach(function () {
  vi.useFakeTimers()
})

afterEach(function () {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('the editable inquiry layout', () => {
  it('uses the approved structure and leaves no empty-state text before the first question', function () {
    const card = item()
    const session = new InquirySession(card.suggestion, { before: 'The ', after: ' ship.' }, function () {
      return new Promise<InquiryReply>(function () {})
    })
    const panel = createInquiryPanel({ item: card, session: session, onBack: function () {}, onLayout: function () {} })
    document.body.appendChild(panel.node)
    expect(panel.node.className).toContain('inquiry')
    expect(panel.node.className).toContain('consult')
    const head = one(panel.node, '.consult-head')
    expect(head.className).toContain('inquiry-head')
    expect(head.tagName).toBe('HEADER')
    expect(one(panel.node, '.ref').tagName).toBe('SECTION')
    expect(panel.node.children[0]).toBe(head)
    expect(panel.node.children[1]?.className).toContain('ref')
    expect(panel.node.children[2]?.className).toContain('consult-body')
    expect(panel.node.children[3]?.className).toContain('composer')
    expect(one(panel.node, '.consult-body .log').textContent).toBe('')
    expect(panel.node.textContent).not.toContain('Escribe tu pregunta')
    expect(panel.node.textContent).not.toContain('Repetir demo')
    expect(panel.node.textContent).not.toContain('Usa fuentes de confianza')
    const css = readFileSync('src/taskpane/taskpane.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const body = /\.app-body-inquiry \{([^}]*)\}/.exec(css)
    expect(body).not.toBeNull()
    expect((body as RegExpExecArray)[1]).toContain('padding: 0')
    const composerCss = /\.inquiry \.composer \{([^}]*)\}/.exec(css)
    expect(composerCss).not.toBeNull()
    expect((composerCss as RegExpExecArray)[1]).toContain('padding: 12px 16px')
  })

  it('shows the model selector with the Workflow default and temporary models, sends the chosen one and keeps the send button at the right', function () {
    const asked: { model?: string }[] = []
    const card = item()
    const ask: AskInquiry = function (request) {
      asked.push(request as { model?: string })
      return Promise.resolve({ threadId: 't1', answer: 'Because.' })
    }
    const models = [
      { id: 'a/one', name: 'Uno', provider: 'A' },
      { id: 'b/two', name: 'Dos', provider: 'B' }
    ]
    const session = new InquirySession(card.suggestion, { before: 'The ', after: ' ship.' }, ask, undefined, {
      models: models,
      defaultModel: 'b/two'
    })
    const panel = createInquiryPanel({ item: card, session: session, onBack: function () {}, onLayout: function () {} })
    document.body.appendChild(panel.node)
    const select = one<HTMLSelectElement>(panel.node, '.compose-row select')
    const groups = select.querySelectorAll('optgroup')
    expect(groups.length).toBe(2)
    expect(groups[0]?.getAttribute('label')).toBe('Predeterminado del Workflow')
    expect(groups[1]?.getAttribute('label')).toBe('Solo en esta consulta')
    const options = select.querySelectorAll('option')
    expect(select.options.length).toBe(2)
    expect(options[0]?.value).toBe('b/two')
    expect(options[0]?.textContent).toBe('Dos (Workflow)')
    expect(options[1]?.value).toBe('a/one')
    expect(options[1]?.textContent).toBe('Uno')
    expect(select.value).toBe('b/two')
    const scope = one(panel.node, '.scope')
    expect(scope.hidden).toBe(true)
    select.value = 'a/one'
    select.dispatchEvent(new Event('change'))
    expect(scope.hidden).toBe(false)
    expect(scope.textContent).toContain('Solo en esta consulta.')
    const back = one<HTMLButtonElement>(scope, '.link')
    expect(back.textContent).toBe('Volver al del Workflow')
    back.click()
    expect(select.value).toBe('b/two')
    expect(scope.hidden).toBe(true)
    const plainSession = new InquirySession(card.suggestion, { before: 'The ', after: ' ship.' }, ask, undefined, { models: models })
    const plainPanel = createInquiryPanel({ item: card, session: plainSession, onBack: function () {}, onLayout: function () {} })
    document.body.appendChild(plainPanel.node)
    const plainSelect = one<HTMLSelectElement>(plainPanel.node, '.compose-row select')
    plainSelect.value = 'b/two'
    plainSelect.dispatchEvent(new Event('change'))
    one<HTMLButtonElement>(one(plainPanel.node, '.scope'), '.link').click()
    expect(plainSelect.value).toBe('a/one')
    expect(one(plainPanel.node, '.scope').hidden).toBe(true)
    select.value = 'a/one'
    select.dispatchEvent(new Event('change'))
    const box = one<HTMLTextAreaElement>(panel.node, 'textarea')
    box.value = 'Why?'
    box.dispatchEvent(new Event('input'))
    one<HTMLButtonElement>(panel.node, '.inquiry-composer .btn-primary').click()
    return Promise.resolve().then(function () {
      expect(asked[0]?.model).toBe('a/one')
    })
  })

  it('draws the live steps with a moving band and advances elapsed time without redrawing the panel or moving focus', function () {
    vi.useFakeTimers()
    const card = item()
    const live: InquiryStep[] = [
      { kind: 'read_card', state: 'ok', durationMs: 500 },
      { kind: 'search_rae', state: 'running', durationMs: 1400, query: 'synthetic' }
    ]
    const later = function (run: () => void, ms: number): () => void {
      const timer = setTimeout(run, ms)
      return function () { clearTimeout(timer) }
    }
    const session = new InquirySession(card.suggestion, { before: 'The ', after: ' ship.' }, function () {
      return new Promise<InquiryReply>(function () {})
    }, undefined, {
      progress: true,
      progressOf: function () { return Promise.resolve(live) },
      later: later,
      now: function () { return Date.now() }
    })
    const panel = createInquiryPanel({ item: card, session: session, onBack: function () {}, onLayout: function () {} })
    document.body.appendChild(panel.node)
    panel.shown()
    const box = one<HTMLTextAreaElement>(panel.node, 'textarea')
    box.value = 'Why?'
    box.dispatchEvent(new Event('input'))
    one<HTMLButtonElement>(panel.node, '.inquiry-composer .btn-primary').click()
    expect(box.readOnly).toBe(false)
    expect(one(panel.node, '[aria-label="Detener respuesta"]')).toBeDefined()
    expect(panel.node.querySelector('.inquiry-composer .btn-primary')).toBeNull()
    expect(one(panel.node, '.step-line.live .live-dot')).toBeDefined()
    return vi.advanceTimersByTimeAsync(500).then(function () {
      const lines = panel.node.querySelectorAll('.inquiry-steps .step-line')
      expect(lines.length).toBe(2)
      expect(lines[0]?.textContent).toContain('Leyó la corrección')
      expect(one(panel.node, '.step-line.live .live-label').textContent).toBe('Buscando «synthetic» en la RAE…')
      expect(one(panel.node, '.step-line.live .elapsed').textContent).toBe('1,4 s')
      const liveLine = one(panel.node, '.step-line.live')
      const label = one(panel.node, '.live-label')
      const before = panel.node
      return vi.advanceTimersByTimeAsync(300).then(function () {
        expect(one(panel.node, '.step-line.live .elapsed').textContent).toBe('1,7 s')
        expect(one(panel.node, '.step-line.live')).toBe(liveLine)
        expect(one(panel.node, '.live-label')).toBe(label)
        expect(panel.node).toBe(before)
        expect(document.activeElement).toBe(box)
      })
    })
  })

  it('animates only the band and the chevrons, and removes all motion when reduced motion is requested', function () {
    const css = readFileSync('src/taskpane/taskpane.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const band = /\.inquiry \.live-label \{([^}]*)\}/.exec(css)
    expect(band).not.toBeNull()
    expect((band as RegExpExecArray)[1]).toContain('linear-gradient(100deg')
    expect((band as RegExpExecArray)[1]).toContain('animation: sweep 1.8s linear infinite')
    const sweep = /@keyframes sweep \{([^}]*)\}/.exec(css)
    expect(sweep).not.toBeNull()
    expect((sweep as RegExpExecArray)[1]).toContain('mask-position')
    expect((sweep as RegExpExecArray)[1]).not.toContain('translateY')
    const opened = /\.inquiry \[aria-expanded="true"\] > \.chevron \{([^}]*)\}/.exec(css)
    expect(opened).not.toBeNull()
    expect((opened as RegExpExecArray)[1]).toContain('rotate(90deg)')
    const reduced = /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/.exec(css)
    expect(reduced).not.toBeNull()
    expect((reduced as RegExpExecArray)[1]).toContain('animation: none !important')
    expect((reduced as RegExpExecArray)[1]).toContain('transition: none !important')
    expect(css).not.toMatch(/transition[^;]*background-color[^;]*(\.[a-z-]+toggle|ref-toggle|sources-toggle)/)
  })
})
