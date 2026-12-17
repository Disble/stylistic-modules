import { describe, expect, it } from 'vitest'
import type { HubSuggestion } from '@stylistic/hub-contract'
import { NOT_FOUND_MESSAGE } from '@stylistic/core'
import { PARAGRAPH_CHANGED_MESSAGE } from '@stylistic/design'
import { acceptCard, discardCard, rejectCard, restoreReview, startReview } from './review'

/** A note of two paragraphs. */
const NOTE = 'El viaje fue largo y cansado.\n\nLlegamos tarde a la estación.\n'

/** A track-change suggestion with the given anchor and replacement. */
function change(id: string, context: string, anchor: string, suggestedText: string): HubSuggestion {
  return { id, context, anchor, suggestedText, justification: 'Mejora el estilo.', category: 'estilo', severity: 'low', type: 'track-change' }
}

/** Two suggestions that can be located in the note and one that cannot. */
const SUGGESTIONS = [
  change('a', 'El viaje fue largo', 'largo', 'extenso'),
  change('b', 'Llegamos tarde a la estación', 'tarde', 'temprano'),
  change('c', 'El tren salió puntual', 'puntual', 'a tiempo')
]

describe('startReview', () => {
  it('keeps a located suggestion pending with its mark and shows one that cannot be located as not applied with the existing reason', () => {
    const { review, marks } = startReview('doc-1', SUGGESTIONS, NOTE)
    expect(review.cards.map((card) => card.status)).toEqual(['pending', 'pending', 'not-applied'])
    expect(review.cards[2]?.failure).toEqual({ reason: 'not-found', message: NOT_FOUND_MESSAGE })
    expect(marks).toEqual([
      { id: 'a', from: NOTE.indexOf('largo'), to: NOTE.indexOf('largo') + 5 },
      { id: 'b', from: NOTE.indexOf('tarde'), to: NOTE.indexOf('tarde') + 5 }
    ])
  })
})

describe('acceptCard', () => {
  it('replaces only when the range still reads as the original text, otherwise says it can no longer be applied', () => {
    const { review } = startReview('doc-1', SUGGESTIONS, NOTE)
    const applied = acceptCard(review, 'a', 'largo')
    expect(applied.replacement).toBe('extenso')
    expect(applied.review.cards[0]?.status).toBe('accepted')

    const stale = acceptCard(review, 'a', 'larguísimo')
    expect(stale.replacement).toBeUndefined()
    expect(stale.review.cards[0]?.status).toBe('not-applied')
    expect(stale.review.cards[0]?.failure?.message).toBe(PARAGRAPH_CHANGED_MESSAGE)
  })
})

describe('rejectCard', () => {
  it('marks the card rejected and asks for no replacement', () => {
    const { review } = startReview('doc-1', SUGGESTIONS, NOTE)
    const rejected = rejectCard(review, 'a')
    expect(rejected.cards[0]?.status).toBe('rejected')
    expect(rejected.cards[1]?.status).toBe('pending')
  })
})

describe('restoreReview', () => {
  it('locates pending cards again in the current text, turns the ones no longer found into not applied and leaves settled ones alone', () => {
    const started = startReview('doc-1', SUGGESTIONS, NOTE).review
    const settled = rejectCard(started, 'a')
    const edited = 'Una línea nueva al principio.\n\nEl viaje fue largo y cansado.\n\nLlegamos pronto a la estación.\n'
    const { review, marks } = restoreReview(settled, edited)
    expect(review.cards.map((card) => card.status)).toEqual(['rejected', 'not-applied', 'not-applied'])
    expect(marks).toEqual([])

    const moved = 'Una línea nueva al principio.\n\n' + NOTE
    const again = restoreReview(started, moved)
    expect(again.marks).toEqual([
      { id: 'a', from: moved.indexOf('largo'), to: moved.indexOf('largo') + 5 },
      { id: 'b', from: moved.indexOf('tarde'), to: moved.indexOf('tarde') + 5 }
    ])
  })
})

describe('discardCard', () => {
  it('removes a not-applied card from the review and leaves every other card, pending ones included', () => {
    const { review } = startReview('doc-1', SUGGESTIONS, NOTE)
    const discarded = discardCard(review, 'c')
    expect(discarded.cards.map((card) => card.id)).toEqual(['a', 'b'])
    expect(discarded.documentId).toBe('doc-1')
  })

  it('does not remove a card that is not not-applied', () => {
    const { review } = startReview('doc-1', SUGGESTIONS, NOTE)
    expect(discardCard(review, 'a')).toEqual(review)
  })
})
