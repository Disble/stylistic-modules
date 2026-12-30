import { afterEach, describe, expect, it } from 'vitest'
import { InquirySession } from '@stylistic/core'
import type { AskInquiry, InquiryReply } from '@stylistic/core'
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

/** Mounts a panel whose questions answer with the replies given in order. */
function mount(replies: InquiryReply[]): { root: HTMLElement; ask(text: string): Promise<void> } {
  const card = item()
  let index = 0
  const ask: AskInquiry = function () {
    const reply = replies[index++]
    if (!reply) return Promise.reject(new Error('no reply'))
    return Promise.resolve(reply)
  }
  const session = new InquirySession(card.suggestion, { before: 'The ', after: ' ship.' }, ask)
  const panel = createInquiryPanel({ item: card, session: session, onBack: function () {}, onLayout: function () {} })
  document.body.appendChild(panel.node)
  panel.shown()
  return {
    root: panel.node,
    ask: function (text) {
      const box = one<HTMLTextAreaElement>(panel.node, 'textarea')
      box.value = text
      box.dispatchEvent(new Event('input'))
      one<HTMLButtonElement>(panel.node, '.inquiry-composer .btn-primary').click()
      return Promise.resolve().then(function () { return Promise.resolve() })
    }
  }
}

afterEach(function () {
  document.body.innerHTML = ''
})

describe('citations in a group', () => {
  it('marks the passage before the group and only the chosen citation, and returns to it', function () {
    const h = mount([{
      threadId: 't1',
      answer: 'Texto común [1][2].',
      sources: [
        { number: 1, title: 'Alpha', url: 'https://example.org/a', kind: 'specialist' },
        { number: 2, title: 'Beta', url: 'https://example.org/b', kind: 'web' }
      ],
      steps: []
    }])
    return h.ask('Why?').then(function () {
      const cites = h.root.querySelectorAll<HTMLButtonElement>('.inquiry-cite')
      expect(cites.length).toBe(2)
      cites[1]?.click()
      const selected = h.root.querySelectorAll('.claim.selected')
      expect(selected.length).toBe(1)
      expect((selected[0] as HTMLElement).textContent).toContain('Texto común')
      expect(cites[1]?.getAttribute('aria-current')).toBe('true')
      expect(cites[0]?.hasAttribute('aria-current')).toBe(false)
      const sources = h.root.querySelectorAll('.inquiry-source')
      expect((sources[1] as HTMLElement).className).toContain('selected')
      expect((sources[0] as HTMLElement).className).not.toContain('selected')
      const backs = h.root.querySelectorAll<HTMLButtonElement>('.inquiry-source-back')
      backs[1]?.click()
      expect(document.activeElement).toBe(cites[1])
      cites[0]?.click()
      expect(h.root.querySelectorAll('.claim.selected').length).toBe(1)
      expect((h.root.querySelector('.claim.selected') as HTMLElement).textContent).toContain('Texto común')
      expect(cites[0]?.getAttribute('aria-current')).toBe('true')
      expect(cites[1]?.hasAttribute('aria-current')).toBe(false)
      expect((sources[0] as HTMLElement).className).toContain('selected')
      expect((sources[1] as HTMLElement).className).not.toContain('selected')
      backs[0]?.click()
      expect(document.activeElement).toBe(cites[0])
    })
  })

  it('marks no empty passage when the paragraph starts with the citation group, only the citation and its source', function () {
    const h = mount([{
      threadId: 't1',
      answer: '[1][2]',
      sources: [
        { number: 1, title: 'Alpha', url: 'https://example.org/a', kind: 'specialist' },
        { number: 2, title: 'Beta', url: 'https://example.org/b', kind: 'web' }
      ],
      steps: []
    }])
    return h.ask('Why?').then(function () {
      const cites = h.root.querySelectorAll<HTMLButtonElement>('.inquiry-cite')
      expect(cites.length).toBe(2)
      cites[1]?.click()
      expect(cites[1]?.getAttribute('aria-current')).toBe('true')
      expect(cites[0]?.hasAttribute('aria-current')).toBe(false)
      expect(h.root.querySelectorAll('.claim').length).toBe(0)
      expect(h.root.querySelectorAll('.claim.selected').length).toBe(0)
      const sources = h.root.querySelectorAll('.inquiry-source')
      expect((sources[1] as HTMLElement).className).toContain('selected')
      expect((sources[0] as HTMLElement).className).not.toContain('selected')
    })
  })

  it('keeps only one citation, passage and source marked across the whole conversation', function () {
    const h = mount([
      {
        threadId: 't1',
        answer: 'Primera [1].',
        sources: [{ number: 1, title: 'Alpha', url: 'https://example.org/a', kind: 'specialist' }],
        steps: []
      },
      {
        threadId: 't1',
        answer: 'Segunda [2].',
        sources: [{ number: 2, title: 'Beta', url: 'https://example.org/b', kind: 'web' }],
        steps: []
      }
    ])
    return h.ask('First?').then(function () {
      const first = h.root.querySelector<HTMLButtonElement>('.inquiry-cite')
      first?.click()
      expect(h.root.querySelectorAll('.claim.selected').length).toBe(1)
      expect(h.root.querySelectorAll('.inquiry-cite[aria-current="true"]').length).toBe(1)
      expect(h.root.querySelectorAll('.inquiry-source.selected').length).toBe(1)
      return h.ask('Second?')
    }).then(function () {
      const answers = h.root.querySelectorAll('.inquiry-answer')
      const second = answers[1]?.querySelector<HTMLButtonElement>('.inquiry-cite')
      second?.click()
      expect(h.root.querySelectorAll('.claim.selected').length).toBe(1)
      expect(h.root.querySelectorAll('.inquiry-cite[aria-current="true"]').length).toBe(1)
      expect(h.root.querySelectorAll('.inquiry-source.selected').length).toBe(1)
      expect(answers[1]?.querySelector('.claim.selected')).not.toBeNull()
      expect(answers[0]?.querySelector('.claim.selected')).toBeNull()
      expect(answers[0]?.querySelector('.inquiry-cite[aria-current="true"]')).toBeNull()
      expect(answers[0]?.querySelector('.inquiry-source.selected')).toBeNull()
      expect(answers[1]?.querySelector('.inquiry-source.selected')).not.toBeNull()
    })
  })
})
