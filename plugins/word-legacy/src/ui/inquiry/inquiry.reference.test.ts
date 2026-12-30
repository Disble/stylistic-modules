import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import type { Item } from '../../domain/item/item.types'
import { createReference } from './inquiry.helpers'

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

/** The texts of the elements the selector finds whose ancestors are not hidden by CSS. */
function visible(root: HTMLElement, selector: string): string[] {
  const nodes = root.querySelectorAll(selector)
  const out: string[] = []
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i] as HTMLElement
    let shown = true
    for (let at: HTMLElement | null = node; at; at = at.parentElement) {
      if (getComputedStyle(at).display === 'none') { shown = false; break }
    }
    if (shown) out.push(node.textContent || '')
  }
  return out
}

describe('the card reference stylesheet', () => {
  it('draws the approved reference: gray surface, short lines and its own scroll', () => {
    const css = readFileSync('src/taskpane/taskpane.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const reference = /\.inquiry \.ref \{([^}]*)\}/.exec(css)
    expect(reference).not.toBeNull()
    expect((reference as RegExpExecArray)[1]).toContain('background: var(--color-surface-quiet)')
    expect((reference as RegExpExecArray)[1]).toContain('border-bottom: 1px solid var(--color-stroke-quiet)')
    const toggle = /\.inquiry \.ref-toggle \{([^}]*)\}/.exec(css)
    expect(toggle).not.toBeNull()
    expect((toggle as RegExpExecArray)[1]).toContain('min-height: 44px')
    expect((toggle as RegExpExecArray)[1]).toContain('padding: 6px 12px 6px 16px')
    expect((toggle as RegExpExecArray)[1]).toContain('color: var(--color-text)')
    const shortLine = /\.inquiry \.ref-short \.old, \.inquiry \.ref-short \.new \{([^}]*)\}/.exec(css)
    expect(shortLine).not.toBeNull()
    expect((shortLine as RegExpExecArray)[1]).toContain('text-overflow: ellipsis')
    expect((shortLine as RegExpExecArray)[1]).toContain('white-space: nowrap')
    const oldLine = /\.inquiry \.old \{([^}]*)\}/.exec(css)
    expect(oldLine).not.toBeNull()
    expect((oldLine as RegExpExecArray)[1]).toContain('color: var(--color-danger-text)')
    const newLine = /\.inquiry \.new \{([^}]*)\}/.exec(css)
    expect(newLine).not.toBeNull()
    expect((newLine as RegExpExecArray)[1]).toContain('color: var(--color-success-text)')
    expect((newLine as RegExpExecArray)[1]).toContain('font-weight: 600')
    const openTitle = /\.inquiry \.ref-title \{([^}]*)\}/.exec(css)
    expect(openTitle).not.toBeNull()
    expect((openTitle as RegExpExecArray)[1]).toContain('font-size: var(--font-size-caption)')
    expect((openTitle as RegExpExecArray)[1]).toContain('line-height: var(--line-height-caption)')
    expect((openTitle as RegExpExecArray)[1]).toContain('font-weight: 600')
    expect((openTitle as RegExpExecArray)[1]).toContain('color: var(--color-text-muted)')
    const label = /\.inquiry \.ref-label \{([^}]*)\}/.exec(css)
    expect(label).not.toBeNull()
    expect((label as RegExpExecArray)[1]).toContain('font-size: var(--font-size-caption)')
    expect((label as RegExpExecArray)[1]).toContain('line-height: var(--line-height-caption)')
    expect((label as RegExpExecArray)[1]).toContain('font-weight: 400')
    expect((label as RegExpExecArray)[1]).toContain('color: var(--color-text-muted)')
    const reason = /\.inquiry \.why \{([^}]*)\}/.exec(css)
    expect(reason).not.toBeNull()
    expect((reason as RegExpExecArray)[1]).toContain('font-size: var(--font-size-body)')
    expect((reason as RegExpExecArray)[1]).toContain('line-height: var(--line-height-body)')
    expect((reason as RegExpExecArray)[1]).toContain('color: var(--color-text-secondary)')
    const detailPill = /\.inquiry \.ref-detail \.pill \{([^}]*)\}/.exec(css)
    expect(detailPill).not.toBeNull()
    expect((detailPill as RegExpExecArray)[1]).toContain('font-size: var(--font-size-caption)')
    expect((detailPill as RegExpExecArray)[1]).toContain('line-height: var(--line-height-caption)')
    expect((detailPill as RegExpExecArray)[1]).toContain('font-weight: 600')
    expect((detailPill as RegExpExecArray)[1]).toContain('height: 20px')
    const detailSeverity = /\.inquiry \.ref-detail \.severity \{([^}]*)\}/.exec(css)
    expect(detailSeverity).not.toBeNull()
    expect((detailSeverity as RegExpExecArray)[1]).toContain('font-size: var(--font-size-caption)')
    expect((detailSeverity as RegExpExecArray)[1]).toContain('line-height: var(--line-height-caption)')
    expect((detailSeverity as RegExpExecArray)[1]).toContain('color: var(--color-text-muted)')
    const detail = /\.inquiry \.ref-detail \{([^}]*)\}/.exec(css)
    expect(detail).not.toBeNull()
    expect((detail as RegExpExecArray)[1]).toContain('overflow-y: auto')
    expect((detail as RegExpExecArray)[1]).toContain('padding: 0 16px 12px')
    const hidden = /\[hidden\] \{([^}]*)\}/.exec(css)
    expect(hidden).not.toBeNull()
    expect((hidden as RegExpExecArray)[1]).toContain('display: none !important')
  })

  it('keeps the reference toggle hover neutral and the chevron rotating', () => {
    const css = readFileSync('src/taskpane/taskpane.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const hover = /\.inquiry \.ref-toggle:hover \{([^}]*)\}/.exec(css)
    expect(hover).not.toBeNull()
    expect((hover as RegExpExecArray)[1]).toContain('background: var(--color-surface-hover)')
    expect((hover as RegExpExecArray)[1]).toContain('color: var(--color-text)')
    expect(css).toMatch(/\.inquiry \.ref-toggle\[aria-expanded="false"\] svg \{([^}]*)\}/)
    expect(css).toMatch(/\.inquiry \.sources-toggle\[aria-expanded="false"\] svg \{([^}]*)\}/)
    expect(css).toMatch(/\.inquiry \.step-line \.chevron \{([^}]*)\}/)
    expect(css).toMatch(/\.inquiry \[aria-expanded="true"\] > \.chevron \{([^}]*)\}/)
  })
})

describe('the card reference visibility', () => {
  it('shows each text once open and only the short texts folded, with CSS hiding as declared', () => {
    const style = document.createElement('style')
    style.textContent = readFileSync('src/taskpane/taskpane.css', 'utf8')
    document.head.appendChild(style)
    const reference = createReference(item(), function () {})
    document.body.appendChild(reference.node)
    const root = reference.node
    const detailSelector = '.inquiry-detail .diff-original, .inquiry-detail .diff-suggested'
    const shortSelector = '.inquiry-short .diff-original, .inquiry-short .diff-suggested'
    try {
      expect(visible(root, '.inquiry-toggle-title')).toEqual(['Sobre esta tarjeta'])
      expect(visible(root, '.inquiry-detail .inquiry-ref-label')).toEqual(['Original', 'Propuesta'])
      expect(visible(root, detailSelector)).toEqual(['a', 'new a'])
      expect(visible(root, shortSelector)).toEqual([])
      expect(root.querySelectorAll('.inquiry-detail .sr-only').length).toBe(0)
      const foldedLabels: string[] = []
      const foldedHidden = root.querySelectorAll('.inquiry-short .sr-only')
      for (let i = 0; i < foldedHidden.length; i++) {
        foldedLabels.push(foldedHidden[i]?.textContent || '')
      }
      expect(foldedLabels).toContain('Original: ')
      expect(foldedLabels).toContain('Propuesta: ')
      ;(root.querySelector('.inquiry-toggle') as HTMLButtonElement).click()
      expect(visible(root, '.inquiry-toggle-title')).toEqual([])
      expect(visible(root, '.inquiry-detail .inquiry-ref-label')).toEqual([])
      expect(visible(root, detailSelector)).toEqual([])
      expect(visible(root, shortSelector)).toEqual(['Original: a', 'Propuesta: new a'])
    } finally {
      style.remove()
      root.remove()
    }
  })
})
