import { KNOWN_CATEGORIES } from '@stylistic/core'
import { MISSING_TOKEN_MESSAGE } from '../hubAccess/hubAccess.constants'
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

/** The notice above the cards: what the session says, else that the token is missing. */
export function noticeOf(message: string | undefined, tokenMissing: boolean): string | undefined {
  return message ?? (tokenMissing ? MISSING_TOKEN_MESSAGE : undefined)
}

/** Whether the author has nothing left to review: there are cards and none is pending. Cards that were not applied do not count. */
export function isFinished(cards: Card[]): boolean {
  return cards.length > 0 && cards.every((card) => card.status !== 'pending')
}
