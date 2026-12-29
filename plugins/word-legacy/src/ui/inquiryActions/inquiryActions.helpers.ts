import { inquiryExcerpt, InquirySession } from '@stylistic/core'
import type { AppContext } from '../app/app.types'
import type { Item } from '../../domain/item/item.types'
import type { Suggestion } from '../../domain/suggestion/suggestion.types'
import { createInquiryPanel } from '../inquiry/inquiry'
import type { InquiryEntry } from './inquiryActions.types'

/** The first card of the review on screen whose suggestion passes the test. */
export function itemWhere(ctx: AppContext, test: (suggestion: Suggestion) => boolean): Item | undefined {
  const items = ctx.s.current.items
  for (let i = 0; i < items.length; i++) if (test((items[i] as Item).suggestion)) return items[i]
  return undefined
}

/** A card's questions, kept from an earlier visit in the same review or started now. */
export function entryOf(ctx: AppContext, item: Item, onBack: () => void): InquiryEntry {
  const entries = ctx.inquiry.entries
  for (let i = 0; i < entries.length; i++) if ((entries[i] as InquiryEntry).suggestion === item.suggestion) return entries[i] as InquiryEntry
  const suggestion = item.suggestion
  const session = new InquirySession(suggestion, inquiryExcerpt(suggestion), function (request) { return ctx.env.inquiries.inquire(request) })
  const entry = { suggestion: suggestion, panel: createInquiryPanel({ item: item, session: session, onBack: onBack, onLayout: ctx.render }) }
  entries.push(entry)
  return entry
}

/** Puts the focus on the button that opened a card's questions. */
export function focusEntry(root: HTMLElement, id: string): void {
  const cards = root.querySelectorAll('.card')
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i] as HTMLElement
    if (card.getAttribute('data-suggestion-id') !== id) continue
    const button = card.querySelector('.card-inquire .btn') as HTMLElement | null
    if (button) button.focus()
  }
}
