import { KNOWN_CATEGORIES } from '@stylistic/core'
import type { Card } from '../review/review.types'

/** The display name of a category, or the key when it is not a known one. */
export function categoryLabel(key: string): string {
  return KNOWN_CATEGORIES.find((category) => category.key === key)?.label ?? key
}

/** The cards of each group the pane shows, in the order of the review. */
export function groupCards(cards: Card[]): { active: Card[]; processed: Card[]; failed: Card[] } {
  return {
    active: cards.filter((card) => card.status === 'pending'),
    processed: cards.filter((card) => card.status === 'accepted' || card.status === 'rejected'),
    failed: cards.filter((card) => card.status === 'not-applied')
  }
}
