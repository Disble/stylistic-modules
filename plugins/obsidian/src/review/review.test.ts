import { describe, expect, it } from 'vitest'
import type { HubSuggestion } from '@stylistic/hub-contract'
import { NOT_FOUND_MESSAGE } from '@stylistic/core'
import { PARAGRAPH_CHANGED_MESSAGE } from '@stylistic/design'
import { acceptCard, discardCards, finishUpdate, keptOutside, rejectCard, restoreCards, restoreReview, startReview, startSelectionReview, startUpdate, undoUpdate } from './review'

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
    expect(review.cards[2]?.failure).toEqual({ reason: 'not-found', message: NOT_FOUND_MESSAGE, stage: 'context' })
    expect(marks).toEqual([
      { id: 'a', from: NOTE.indexOf('largo'), to: NOTE.indexOf('largo') + 5 },
      { id: 'b', from: NOTE.indexOf('tarde'), to: NOTE.indexOf('tarde') + 5 }
    ])
  })

  it('keeps the severity the hub gave each suggestion', () => {
    const { review } = startReview('doc-1', [{ ...change('a', 'El viaje fue largo', 'largo', 'extenso'), severity: 'high' }], NOTE)
    expect(review.cards[0]?.severity).toBe('high')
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

describe('acceptCard on a comment', () => {
  it('marks a comment-only card as understood without touching the text', () => {
    const comment: HubSuggestion = { id: 'k', context: 'El viaje fue largo', anchor: 'largo', justification: 'Ojo.', category: 'estilo', severity: 'low', type: 'comment-only' }
    const { review } = startReview('doc-1', [comment], NOTE)
    const understood = acceptCard(review, 'k', 'largo')
    expect(understood.replacement).toBeUndefined()
    expect(understood.review.cards[0]?.status).toBe('accepted')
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

describe('discardCards', () => {
  it('removes the not-applied cards asked for and says where each one was, leaving every other card, pending ones included', () => {
    const { review } = startReview('doc-1', SUGGESTIONS, NOTE)
    const { review: after, removed } = discardCards(review, ['c', 'a'])
    expect(after.cards.map((card) => card.id)).toEqual(['a', 'b'])
    expect(after.documentId).toBe('doc-1')
    expect(removed.map((found) => [found.card.id, found.index])).toEqual([['c', 2]])
  })

  it('removes nothing from a review whose cards are not not-applied', () => {
    const { review } = startReview('doc-1', SUGGESTIONS, NOTE)
    expect(discardCards(review, ['a'])).toEqual({ review, removed: [] })
  })
})

describe('restoreCards', () => {
  it('puts the discarded cards back where they were and does not repeat a card that is already there', () => {
    const { review } = startReview('doc-1', [SUGGESTIONS[2] as HubSuggestion, SUGGESTIONS[0] as HubSuggestion, change('d', 'El tren no llegó', 'llegó', 'vino')], NOTE)
    const { review: after, removed } = discardCards(review, ['c', 'd'])
    expect(after.cards.map((card) => card.id)).toEqual(['a'])
    expect(restoreCards(after, removed).cards.map((card) => card.id)).toEqual(['c', 'a', 'd'])
    expect(restoreCards(review, removed).cards.map((card) => card.id)).toEqual(['c', 'a', 'd'])
  })
})

describe('startSelectionReview', () => {
  const start = NOTE.indexOf('Llegamos')
  const selection = { from: start, text: 'Llegamos tarde a la estación.' }

  it('places the suggestions in the selected text at the note offsets and keeps the given cards with their marks first', () => {
    const earlier = startReview('doc-1', [SUGGESTIONS[0] as HubSuggestion], NOTE)
    const kept = earlier.review.cards.map((card) => ({ card, range: { from: NOTE.indexOf('largo'), to: NOTE.indexOf('largo') + 5 } }))
    const { review, marks } = startSelectionReview('doc-1', [SUGGESTIONS[1] as HubSuggestion, SUGGESTIONS[2] as HubSuggestion], selection, kept)
    expect(review.documentId).toBe('doc-1')
    expect(review.cards.map((card) => [card.id, card.status])).toEqual([['a', 'pending'], ['b', 'pending'], ['c', 'not-applied']])
    expect(review.cards[1]?.original).toBe('tarde')
    expect(marks).toEqual([
      { id: 'a', from: NOTE.indexOf('largo'), to: NOTE.indexOf('largo') + 5 },
      { id: 'b', from: NOTE.indexOf('tarde'), to: NOTE.indexOf('tarde') + 5 }
    ])
  })
})

describe('keptOutside', () => {
  it('keeps the pending cards whose mark lies outside the selection and drops every other card', () => {
    const { review } = startReview('doc-1', SUGGESTIONS, NOTE)
    const settled = rejectCard(review, 'b')
    const ranges: Record<string, { from: number; to: number }> = {
      a: { from: NOTE.indexOf('largo'), to: NOTE.indexOf('largo') + 5 },
      b: { from: NOTE.indexOf('tarde'), to: NOTE.indexOf('tarde') + 5 }
    }
    const selection = { from: NOTE.indexOf('Llegamos'), text: 'Llegamos tarde a la estación.' }
    const kept = keptOutside(settled, (id) => ranges[id], selection)
    expect(kept.map((found) => found.card.id)).toEqual(['a'])
    expect(kept[0]?.range).toEqual(ranges['a'])
    expect(keptOutside(undefined, () => undefined, selection)).toEqual([])
    expect(keptOutside(review, (id) => ranges[id], { from: 0, text: NOTE }).map((found) => found.card.id)).toEqual([])
  })
})


describe('card updates', () => {
  const base = () => startReview('doc-1', SUGGESTIONS, NOTE).review

  it('records the checkpoint, the initial proposal on the first change and its origin, keeping the card in place', () => {
    const updated = startUpdate(base(), 'a', 'extenso', 'amplio', 'alternative')
    expect(updated.cards.map((card) => card.id)).toEqual(['a', 'b', 'c'])
    expect(updated.cards[0]).toMatchObject({
      proposed: 'extenso',
      initialText: 'extenso',
      origin: 'alternative',
      update: { from: 'extenso', to: 'amplio' },
      status: 'pending'
    })
  })

  it('finishes showing the new proposal and removes the checkpoint', () => {
    const finished = finishUpdate(startUpdate(base(), 'a', 'extenso', 'amplio', 'alternative'), 'a')
    expect(finished.cards[0]).toMatchObject({ proposed: 'amplio', initialText: 'extenso', origin: 'alternative' })
    expect(finished.cards[0]).not.toHaveProperty('update')
  })

  it('undoes showing the previous proposal and forgets the initial one when it is restored', () => {
    const undone = undoUpdate(startUpdate(base(), 'a', 'extenso', 'amplio', 'alternative'), 'a')
    expect(undone.cards[0]?.proposed).toBe('extenso')
    expect(undone.cards[0]).not.toHaveProperty('update')
    expect(undone.cards[0]).not.toHaveProperty('initialText')
    expect(undone.cards[0]).not.toHaveProperty('origin')
  })

  it('keeps the initial proposal across a second change and forgets it when the initial one is restored', () => {
    const second = startUpdate(finishUpdate(startUpdate(base(), 'a', 'extenso', 'amplio', 'alternative'), 'a'), 'a', 'amplio', 'largo', 'author')
    expect(second.cards[0]).toMatchObject({ initialText: 'extenso', origin: 'author', update: { from: 'amplio', to: 'largo' } })
    const restored = finishUpdate(startUpdate(finishUpdate(second, 'a'), 'a', 'largo', 'extenso', 'author'), 'a')
    expect(restored.cards[0]?.proposed).toBe('extenso')
    expect(restored.cards[0]).not.toHaveProperty('initialText')
    expect(restored.cards[0]).not.toHaveProperty('origin')
  })

  it('does nothing for a card it does not know', () => {
    const review = base()
    expect(startUpdate(review, 'zz', 'a', 'b', 'author')).toEqual(review)
    expect(finishUpdate(review, 'zz')).toEqual(review)
    expect(undoUpdate(review, 'zz')).toEqual(review)
  })
})
