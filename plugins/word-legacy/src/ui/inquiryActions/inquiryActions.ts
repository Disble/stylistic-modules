import type { InquiryAvailability } from '@stylistic/core'
import type { AppContext } from '../app/app.types'
import { proposalText } from '../../flow/flow.helpers'
import { INQUIRY_RETRY, LIVE_INQUIRY_ENTRIES } from './inquiryActions.constants'
import { addEntries, cancelInquiryRetry, entryOf, focusEntry, itemWhere, refreshPanels, sameConversationCard, scheduleInquiryRetry } from './inquiryActions.helpers'
import type { InquiryState } from './inquiryActions.types'

/** Stops every question's polling and timers when the pane is torn down and forgets its entries. */
export function stopAllInquiries(): void {
  cancelInquiryRetry()
  if (INQUIRY_RETRY.context) INQUIRY_RETRY.context.inquiry.check = undefined
  INQUIRY_RETRY.context = undefined
  const entries = LIVE_INQUIRY_ENTRIES.slice()
  LIVE_INQUIRY_ENTRIES.length = 0
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index]
    if (!entry) continue
    entry.panel.destroy()
    entry.session.stopPolling()
  }
}

/** The questions of a pane that has just been opened: none, and no entry until the hub allows it. */
export function createInquiryState(): InquiryState {
  return { available: false, progress: false, alternatives: false, proposalText: false, entries: [], open: undefined, listScroll: 0 }
}

/** Asks the hub whether this pane may ask questions and what it announced; a review on screen then gets its entries. */
export function detectInquiries(ctx: AppContext): void {
  cancelInquiryRetry()
  INQUIRY_RETRY.context = ctx
  const host = ctx.env.inquiries as AppContext['env']['inquiries'] & {
    inquiryAvailability?: () => Promise<InquiryAvailability>
  }
  const check: Promise<InquiryAvailability> = host.inquiryAvailability
    ? host.inquiryAvailability()
    : host.canInquire().then(function (available): InquiryAvailability {
      return { available: available === true, progress: false }
    })
  ctx.inquiry.check = check
  ctx.inquiry.checking = true
  const waiting = ctx.inquiry.entries
  for (let index = 0; index < waiting.length; index++) {
    const entry = waiting[index]
    if (entry) entry.session.pausePolling()
  }
  refreshPanels(ctx)
  function unavailable(): void {
    if (ctx.inquiry.check !== check) return
    ctx.inquiry.checking = false
    const wasAvailable = ctx.inquiry.available
    ctx.inquiry.available = false
    ctx.inquiry.progress = false
    ctx.inquiry.alternatives = false
    ctx.inquiry.proposalText = false
    const entries = ctx.inquiry.entries
    for (let index = 0; index < entries.length; index++) {
      const entry = entries[index]
      if (entry) entry.session.stopPolling()
    }
    if (wasAvailable) ctx.render()
    refreshPanels(ctx)
  }
  check.then(function (availability) {
    if (ctx.inquiry.check !== check) return
    if (!availability || availability.available !== true) {
      unavailable()
      return
    }
    ctx.inquiry.checking = false
    ctx.inquiry.available = true
    ctx.inquiry.progress = availability.progress === true
    ctx.inquiry.alternatives = availability.alternatives === true
    ctx.inquiry.proposalText = availability.proposalText === true
    ctx.inquiry.models = availability.models
    ctx.inquiry.defaultModel = availability.defaultModel
    addEntries(ctx, function (id) { openInquiry(ctx, id) })
    if (ctx.inquiry.open) ctx.inquiry.open.session.resumePolling()
    refreshPanels(ctx)
  }, function () {
    unavailable()
    if (ctx.inquiry.check !== check) return
    scheduleInquiryRetry(ctx, check, function () { detectInquiries(ctx) })
  })
}

/** Opens a card's questions over the whole pane. Nothing is sent until the author sends it. */
export function openInquiry(ctx: AppContext, id: string, onUseAlternative?: (text: string) => void): void {
  const item = itemWhere(ctx, function (suggestion) { return suggestion.id === id })
  if (!item) return
  const list = ctx.root.querySelector('.results-scroll') as HTMLElement | null
  ctx.inquiry.listScroll = list ? list.scrollTop : 0
  const entry = entryOf(ctx, item, function () { closeInquiry(ctx) }, onUseAlternative)
  if (LIVE_INQUIRY_ENTRIES.indexOf(entry) < 0) LIVE_INQUIRY_ENTRIES.push(entry)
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
    const item = itemWhere(ctx, function (suggestion) { return suggestion.id === entry.suggestion.id })
    if (item && sameConversationCard(entry.session.card, item.suggestion, item.initialText)) {
      entry.suggestion = item.suggestion
      entry.session.setProposal(proposalText(item.suggestion))
      kept.push(entry)
    } else {
      entry.panel.destroy()
      entry.session.stopPolling()
      const live = LIVE_INQUIRY_ENTRIES.indexOf(entry)
      if (live >= 0) LIVE_INQUIRY_ENTRIES.splice(live, 1)
    }
  }
  state.entries = kept
  if (state.open && state.entries.indexOf(state.open) < 0) state.open = undefined
}
