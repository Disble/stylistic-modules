import { CHIP_ARIA_PREFIXES, CHIP_LABELS } from '@stylistic/design'
import type { Card } from '../review/review.types'
import { FILTER_ORDER } from './filters.constants'
import { bucketOf } from './filters.helpers'
import type { Chip, Filter, FilterCounts } from './filters.types'

/** How many cards each filter shows: every card counts under `all` and under its own bucket. */
export function countCards(cards: ReadonlyArray<Card>): FilterCounts {
  const counts: FilterCounts = { all: cards.length, high: 0, medium: 0, low: 0, accepted: 0, rejected: 0, failed: 0 }
  cards.forEach((card) => {
    const bucket = bucketOf(card)
    if (bucket) counts[bucket] += 1
  })
  return counts
}

/** The cards `filter` shows, in review order. */
export function visibleCards(cards: Card[], filter: Filter): Card[] {
  return filter === 'all' ? cards : cards.filter((card) => bucketOf(card) === filter)
}

/** The chips to draw: `all` always, the others only while they have cards. */
export function chipsOf(counts: FilterCounts): Chip[] {
  return FILTER_ORDER.filter((filter) => filter === 'all' || counts[filter] > 0).map((filter) => ({
    filter,
    label: CHIP_LABELS[filter],
    count: counts[filter],
    ariaLabel: `${CHIP_ARIA_PREFIXES[filter]} (${counts[filter]})`
  }))
}
