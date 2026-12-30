import type { InquiryAvailability } from '@stylistic/core'
import type { AppContext } from '../app/app.types'
import { LIVE_INQUIRY_SESSIONS } from './inquiryActions.constants'
import { addEntries, entryOf, focusEntry, itemWhere } from './inquiryActions.helpers'
import type { InquiryState } from './inquiryActions.types'

/** Stops every question's polling when the pane is torn down and forgets its sessions. */
export function stopAllInquiries(): void {
  const sessions = LIVE_INQUIRY_SESSIONS.slice()
  LIVE_INQUIRY_SESSIONS.length = 0
  for (let index = 0; index < sessions.length; index++) {
    const session = sessions[index]
    if (session) session.stopPolling()
  }
}

/** The questions of a pane that has just been opened: none, and no entry until the hub allows it. */
export function createInquiryState(): InquiryState {
  return { available: false, progress: false, entries: [], open: undefined, listScroll: 0 }
}

/** Asks the hub once whether this pane may ask questions and what it announced; a review on screen then gets its entries. */
export function detectInquiries(ctx: AppContext): void {
  const host = ctx.env.inquiries as AppContext['env']['inquiries'] & {
    inquiryAvailability?: () => Promise<InquiryAvailability>
  }
  const check: Promise<InquiryAvailability> = host.inquiryAvailability
    ? host.inquiryAvailability()
    : host.canInquire().then(function (available): InquiryAvailability {
      return { available: available === true, progress: false }
    })
  check.then(function (availability) {
    if (!availability || availability.available !== true) return
    ctx.inquiry.available = true
    ctx.inquiry.progress = availability.progress === true
    ctx.inquiry.models = availability.models
    ctx.inquiry.defaultModel = availability.defaultModel
    addEntries(ctx, function (id) { openInquiry(ctx, id) })
  }, function () {})
}

/** Opens a card's questions over the whole pane. Nothing is sent until the author sends it. */
export function openInquiry(ctx: AppContext, id: string): void {
  const item = itemWhere(ctx, function (suggestion) { return suggestion.id === id })
  if (!item) return
  const list = ctx.root.querySelector('.results-scroll') as HTMLElement | null
  ctx.inquiry.listScroll = list ? list.scrollTop : 0
  const entry = entryOf(ctx, item, function () { closeInquiry(ctx) })
  if (LIVE_INQUIRY_SESSIONS.indexOf(entry.session) < 0) LIVE_INQUIRY_SESSIONS.push(entry.session)
  entry.session.resumePolling()
  ctx.inquiry.open = entry
  ctx.render()
  entry.panel.shown()
}

/** Goes back to the card, which stays as it was. */
export function closeInquiry(ctx: AppContext): void {
  const open = ctx.inquiry.open
  if (!open) return
  open.session.pausePolling()
  ctx.inquiry.open = undefined
  ctx.render()
  const list = ctx.root.querySelector('.results-scroll') as HTMLElement | null
  if (list) list.scrollTop = ctx.inquiry.listScroll
  focusEntry(ctx.root, open.suggestion.id)
}

/** Forgets the questions whose review is no longer on screen, and closes the panel if it was one of them. */
export function dropPastInquiries(ctx: AppContext): void {
  const state = ctx.inquiry
  const kept: typeof state.entries = []
  for (let index = 0; index < state.entries.length; index++) {
    const entry = state.entries[index]
    if (!entry) continue
    if (itemWhere(ctx, function (suggestion) { return suggestion === entry.suggestion })) {
      kept.push(entry)
    } else {
      entry.session.stopPolling()
      const live = LIVE_INQUIRY_SESSIONS.indexOf(entry.session)
      if (live >= 0) LIVE_INQUIRY_SESSIONS.splice(live, 1)
    }
  }
  state.entries = kept
  if (state.open && state.entries.indexOf(state.open) < 0) state.open = undefined
}

/** Keeps the author's model choice for one card until they change it; undefined returns to the hub's usual one. */
export function chooseInquiryModel(ctx: AppContext, id: string, model: string | undefined): void {
  const entries = ctx.inquiry.entries
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index]
    if (entry && entry.suggestion.id === id) {
      entry.session.chooseModel(model)
      return
    }
  }
}
