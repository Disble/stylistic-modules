import { describe, expect, it } from 'vitest'
import { CHIP_ARIA_PREFIXES, CHIP_LABELS } from '@stylistic/design'
import type { Card } from '../review/review.types'
import { chipsOf, countCards, visibleCards } from './filters'

/** A card with the given status and severity. */
function card(id: string, status: Card['status'], severity?: Card['severity']): Card {
  return { id, category: 'estilo', type: 'track-change', context: 'c', anchor: 'a', justification: 'j', status, ...(severity ? { severity } : {}) }
}

/** Six cards: two pending with a severity, one settled each way, one not applied and one pending saved without a severity. */
const CARDS = [card('a', 'pending', 'high'), card('b', 'pending', 'low'), card('c', 'accepted', 'high'), card('d', 'rejected', 'medium'), card('e', 'not-applied', 'high'), card('f', 'pending')]

describe('countCards', () => {
  it('counts every card under all, a pending card under its severity, and a settled or not-applied one under its status', () => {
    expect(countCards(CARDS)).toEqual({ all: 6, high: 1, medium: 0, low: 1, accepted: 1, rejected: 1, failed: 1 })
  })
})

describe('visibleCards', () => {
  it('shows every card under all and only the ones of the bucket otherwise', () => {
    expect(visibleCards(CARDS, 'all')).toHaveLength(6)
    expect(visibleCards(CARDS, 'high').map((found) => found.id)).toEqual(['a'])
    expect(visibleCards(CARDS, 'failed').map((found) => found.id)).toEqual(['e'])
    expect(visibleCards(CARDS, 'medium')).toEqual([])
  })
})

describe('chipsOf', () => {
  it('always offers all and offers each other chip only while its bucket has cards, with the shared texts and the count', () => {
    const chips = chipsOf(countCards(CARDS))
    expect(chips.map((chip) => chip.filter)).toEqual(['all', 'high', 'low', 'accepted', 'rejected', 'failed'])
    expect(chips[0]).toEqual({ filter: 'all', label: CHIP_LABELS.all, count: 6, ariaLabel: `${CHIP_ARIA_PREFIXES.all} (6)` })
    expect(chipsOf(countCards([])).map((chip) => chip.filter)).toEqual(['all'])
  })
})
