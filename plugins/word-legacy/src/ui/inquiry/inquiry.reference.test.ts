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
  it('draws the reference edge to edge, folded small and with its own scroll', () => {
    const css = readFileSync('src/taskpane/taskpane.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).not.toMatch(/display\s*:\s*grid|gap\s*:|:focus-visible/)
    const reference = /\.inquiry-reference \{([^}]*)\}/.exec(css)
    expect(reference).not.toBeNull()
    expect((reference as RegExpExecArray)[1]).toContain('background: var(--color-surface-quiet)')
    expect((reference as RegExpExecArray)[1]).toContain('border-top: 1px solid var(--color-stroke-quiet)')
    expect((reference as RegExpExecArray)[1]).toContain('border-bottom: 1px solid var(--color-stroke-quiet)')
    const title = /\.inquiry-toggle-title \{([^}]*)\}/.exec(css)
    expect(title).not.toBeNull()
    expect((title as RegExpExecArray)[1]).toContain('font-size: var(--font-size-caption)')
    expect((title as RegExpExecArray)[1]).toContain('font-weight: 600')
    const shortLine = /\.inquiry-short \.diff-original, \.inquiry-short \.diff-suggested \{([^}]*)\}/.exec(css)
    expect(shortLine).not.toBeNull()
    expect((shortLine as RegExpExecArray)[1]).toContain('font-size: var(--font-size-caption)')
    expect((shortLine as RegExpExecArray)[1]).toContain('text-overflow: ellipsis')
    expect((shortLine as RegExpExecArray)[1]).toContain('white-space: nowrap')
    const detail = /\.inquiry-detail \{([^}]*)\}/.exec(css)
    expect(detail).not.toBeNull()
    expect((detail as RegExpExecArray)[1]).toContain('max-height: 40vh')
    expect((detail as RegExpExecArray)[1]).toContain('overflow-y: auto')
    const proposal = /\.inquiry-detail \.diff-suggested \{([^}]*)\}/.exec(css)
    expect(proposal).not.toBeNull()
    expect((proposal as RegExpExecArray)[1]).toContain('white-space: pre-wrap')
    const hidden = /\[hidden\] \{([^}]*)\}/.exec(css)
    expect(hidden).not.toBeNull()
    expect((hidden as RegExpExecArray)[1]).toContain('display: none !important')
    const composer = /\.inquiry-composer \{([^}]*)\}/.exec(css)
    expect(composer).not.toBeNull()
    expect((composer as RegExpExecArray)[1]).toContain('padding: var(--space-12) var(--space-16)')
    expect((composer as RegExpExecArray)[1]).toContain('border-top: 1px solid var(--color-stroke-quiet)')
  })

  it('draws the three toggles with the same thin CSS chevron, turning with aria-expanded', () => {
    const css = readFileSync('src/taskpane/taskpane.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const chevron = /\.inquiry-toggle:after, \.inquiry-activity-toggle:after, \.inquiry-sources-toggle:after \{([^}]*)\}/.exec(css)
    expect(chevron).not.toBeNull()
    const body = (chevron as RegExpExecArray)[1]
    expect(body).toContain('width: 8px')
    expect(body).toContain('height: 8px')
    expect(body).toContain('border-right: 1.5px solid var(--color-text-secondary)')
    expect(body).toContain('border-bottom: 1.5px solid var(--color-text-secondary)')
    expect(body).not.toContain('border-top-width')
    expect(body).not.toContain('border-bottom-color')
    expect(body).toContain('-ms-transform: rotate(-135deg)')
    expect(body).toContain('transform: rotate(-135deg)')
    const folded = /\.inquiry-toggle\[aria-expanded="false"\]:after, \.inquiry-activity-toggle\[aria-expanded="false"\]:after, \.inquiry-sources-toggle\[aria-expanded="false"\]:after \{([^}]*)\}/.exec(css)
    expect(folded).not.toBeNull()
    expect((folded as RegExpExecArray)[1]).toContain('-ms-transform: rotate(45deg)')
    expect((folded as RegExpExecArray)[1]).toContain('transform: rotate(45deg)')
    const activity = /\n\.inquiry-activity-toggle:after, \.inquiry-sources-toggle:after \{([^}]*)\}/.exec(css)
    expect(activity).not.toBeNull()
    expect((activity as RegExpExecArray)[1]).toContain('right: 6px')
    expect((activity as RegExpExecArray)[1]).toContain('top: 12px')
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
    const selector = '.diff-original, .diff-suggested'
    try {
      expect(visible(root, '.inquiry-toggle-title')).toEqual(['Sobre esta tarjeta'])
      expect(visible(root, selector)).toEqual(['Original: a', 'Propuesta: new a'])
      ;(root.querySelector('.inquiry-toggle') as HTMLButtonElement).click()
      expect(visible(root, '.inquiry-toggle-title')).toEqual([])
      expect(visible(root, selector)).toEqual(['Original: a', 'Propuesta: new a'])
    } finally {
      style.remove()
      root.remove()
    }
  })
})
