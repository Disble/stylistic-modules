import type { AppContext } from '../app/app.types'
import { entryOf, focusEntry, itemWhere } from './inquiryActions.helpers'
import type { InquiryState } from './inquiryActions.types'

/** The questions of a pane that has just been opened: none, and no entry until the hub allows it. */
export function createInquiryState(): InquiryState {
  return { available: false, entries: [], open: undefined, listScroll: 0 }
}

/** Asks the hub once whether this pane may ask questions; a review already on screen then gets its entries. */
export function detectInquiries(ctx: AppContext): void {
  ctx.env.inquiries.canInquire().then(function (available) {
    if (!available) return
    ctx.inquiry.available = true
    if (ctx.s.current.phase === 'done' && ctx.s.view === 'main') ctx.render()
  })
}

/** Opens a card's questions over the whole pane. Nothing is sent until the author sends it. */
export function openInquiry(ctx: AppContext, id: string): void {
  const item = itemWhere(ctx, function (suggestion) { return suggestion.id === id })
  if (!item) return
  const list = ctx.root.querySelector('.results-scroll') as HTMLElement | null
  ctx.inquiry.listScroll = list ? list.scrollTop : 0
  const entry = entryOf(ctx, item, function () { closeInquiry(ctx) })
  ctx.inquiry.open = entry
  ctx.render()
  entry.panel.shown()
}

/** Goes back to the card, which stays as it was. */
export function closeInquiry(ctx: AppContext): void {
  const open = ctx.inquiry.open
  if (!open) return
  ctx.inquiry.open = undefined
  ctx.render()
  const list = ctx.root.querySelector('.results-scroll') as HTMLElement | null
  if (list) list.scrollTop = ctx.inquiry.listScroll
  focusEntry(ctx.root, open.suggestion.id)
}

/** Forgets the questions whose review is no longer on screen, and closes the panel if it was one of them. */
export function dropPastInquiries(ctx: AppContext): void {
  const state = ctx.inquiry
  state.entries = state.entries.filter(function (entry) {
    return !!itemWhere(ctx, function (suggestion) { return suggestion === entry.suggestion })
  })
  if (state.open && state.entries.indexOf(state.open) < 0) state.open = undefined
}
