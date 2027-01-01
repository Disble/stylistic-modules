import type { ResultsFilterState } from '@stylistic/core'
import type { Item } from '../item/item.types'

/**
 * The decision-state bucket of a card, or null while it is still being confirmed in Word. Cards in the
 * "Por revisar" group are pending (the shared panel's getResultsPanelCardBucket).
 */
export function filterStateOf(item: Item, resolving: { [id: string]: boolean }): ResultsFilterState | null {
  if (item.status === 'failed') return 'failed'
  if (resolving[item.suggestion.id]) return null
  if (item.status === 'accepted') return 'accepted'
  if (item.status === 'rejected') return 'rejected'
  if (item.status === 'closed') return 'failed'
  return 'pending'
}
