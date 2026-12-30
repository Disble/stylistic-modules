import { inquiryExcerpt, InquirySession, sameInquiryCard } from '@stylistic/core'
import type { InquiryDocument, InquiryModel, InquiryStep } from '@stylistic/core'
import type { AppContext } from '../app/app.types'
import type { Item } from '../../domain/item/item.types'
import type { Suggestion } from '../../domain/suggestion/suggestion.types'
import { inquireRow } from '../card/card.helpers'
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
  for (let i = 0; i < entries.length; i++) {
    const held = entries[i] as InquiryEntry
    if (held.suggestion.id === item.suggestion.id && sameInquiryCard(held.suggestion, item.suggestion)) {
      held.suggestion = item.suggestion
      return held
    }
  }
  const suggestion = item.suggestion
  const host = ctx.env.inquiries as AppContext['env']['inquiries'] & {
    readInquiry?: (cardId: string, suggestion: Suggestion) => InquiryDocument | Promise<InquiryDocument | undefined> | undefined
    inquiryProgress?: (progressId: string) => Promise<readonly InquiryStep[]>
  }
  const readInquiry = host.readInquiry
  const progressOf = host.inquiryProgress
  const session = new InquirySession(
    suggestion,
    inquiryExcerpt(suggestion),
    function (request) { return ctx.env.inquiries.inquire(request) },
    readInquiry ? function () { return readInquiry(suggestion.id, suggestion) } : undefined,
    {
      progress: function () { return ctx.inquiry.progress === true },
      alternatives: function () { return ctx.inquiry.alternatives === true },
      models: ctx.inquiry.models as readonly InquiryModel[] | undefined,
      defaultModel: ctx.inquiry.defaultModel,
      ...(progressOf ? { progressOf: function (id: string) { return progressOf(id) } } : {}),
      later: function (run: () => void, ms: number) {
        const timer = setTimeout(run, ms)
        return function () { clearTimeout(timer) }
      },
      now: function () { return new Date().getTime() }
    }
  )
  const entry = {
    suggestion: suggestion,
    session: session,
    panel: createInquiryPanel({
      item: item,
      session: session,
      onBack: onBack,
      onLayout: ctx.render,
      canAsk: function () { return ctx.inquiry.available === true && ctx.inquiry.checking !== true }
    })
  }
  entries.push(entry)
  return entry
}

/** Adds the entry to the pending cards on screen. The rest of the pane is left alone: the author may be typing in it. */
export function addEntries(ctx: AppContext, onInquire: (id: string) => void): void {
  const cards = ctx.root.querySelectorAll('.card')
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i] as HTMLElement
    if (card.querySelector('.card-inquire')) continue
    const id = card.getAttribute('data-suggestion-id') as string
    const item = itemWhere(ctx, function (suggestion) { return suggestion.id === id })
    const row = item && inquireRow({ canInquire: true, resolving: !!ctx.s.resolving[id], item: item }, { onInquire: onInquire })
    if (row) card.appendChild(row)
  }
}

/** Redraws every card's panel so its controls agree with the current access. */
export function refreshPanels(ctx: AppContext): void {
  const entries = ctx.inquiry.entries
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index]
    if (entry) entry.panel.refresh()
  }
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
