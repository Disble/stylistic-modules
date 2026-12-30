import { describe, expect, it } from 'vitest'
import { captureEditorialInquiry, sameInquiryCard } from '../index'

const card = {
  id: '0123456789abcdef', type: 'track-change' as const, category: 'Style',
  context: 'The blue boat.', anchor: 'blue', justification: 'Check the adjective.'
}
const question = 'Why change this adjective?'
const excerpt = { before: 'A quiet lake.', after: 'The sun set.' }

describe('captureEditorialInquiry', () => {
  it('keeps a fixed card and excerpt, without host or corrector state', () => {
    const source = { ...card, severity: 'low' as const, suggestedText: '**blue**', history: ['private'] }
    const local = { ...excerpt, document: 'unrelated text' }
    const inquiry = captureEditorialInquiry(question, source, local)
    source.suggestedText = 'green'
    local.before = 'changed later'
    expect(inquiry).toStrictEqual({
      question, card: { ...card, severity: 'low', suggestedText: '**blue**' }, surrounding: excerpt
    })
  })

  it('maps the same deletion from both Word plugins and Obsidian without losing the empty value', () => {
    const word = { ...card, severity: 'high' as const, suggestedText: '' }
    const note = { ...card, severity: 'high' as const, proposed: '', status: 'pending' }
    const expected = { question, card: word, surrounding: excerpt }
    expect(captureEditorialInquiry(question, word, excerpt)).toStrictEqual(expected)
    expect(captureEditorialInquiry(question, note, excerpt)).toStrictEqual(expected)
  })

  it('keeps observed text separate from the anchor without inventing severity or a replacement', () => {
    const comment = { ...card, type: 'comment-only' as const, original: 'Blue' }
    const note = Object.freeze({ ...comment, status: 'not-applied', failure: { message: 'not found' } })
    expect(captureEditorialInquiry(question, note, excerpt)).toStrictEqual({
      question, card: comment, surrounding: excerpt
    })
  })
})

describe('sameInquiryCard', () => {
  const initial = {
    ...card, suggestedText: 'celeste', original: 'azul'
  }
  const changed = { ...initial, suggestedText: 'turquesa', initialText: 'celeste' }

  it('compares the initial card when the current proposal has changed', () => {
    expect(sameInquiryCard(initial, changed)).toBe(true)
    expect(sameInquiryCard(initial, { ...changed, initialText: 'otra' })).toBe(false)
    expect(sameInquiryCard(initial, { ...initial, suggestedText: 'turquesa' })).toBe(false)
  })
})
