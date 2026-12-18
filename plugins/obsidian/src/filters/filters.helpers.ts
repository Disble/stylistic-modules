import type { Card } from '../review/review.types'
import type { Filter } from './filters.types'

/** The chip a card counts under besides `all`: its outcome once settled or not applied, else its severity (none for a card saved without one). */
export function bucketOf(card: Card): Exclude<Filter, 'all'> | undefined {
  if (card.status === 'not-applied') return 'failed'
  if (card.status === 'accepted' || card.status === 'rejected') return card.status
  return card.severity
}
