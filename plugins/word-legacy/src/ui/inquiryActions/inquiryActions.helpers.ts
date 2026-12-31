import { inquiryExcerpt, InquirySession, sameInquiryCard } from '@stylistic/core'
import type { InquiryAvailability, InquiryCard, InquiryDocument, InquiryModel, InquiryProgress, InquiryStep } from '@stylistic/core'
import type { AppContext } from '../app/app.types'
import type { Item } from '../../domain/item/item.types'
import type { Suggestion } from '../../domain/suggestion/suggestion.types'
import { proposalText } from '../../flow/flow.helpers'
import { inquireRow } from '../card/card.helpers'
import { el } from '../kit/dom/dom'
import { createInquiryPanel } from '../inquiry/inquiry'
import { INQUIRY_RETRY, INQUIRY_RETRY_MS } from './inquiryActions.constants'
import type { InquiryEntry } from './inquiryActions.types'

/** Cancels a pending retry, when the review or the pane goes away. */
export function cancelInquiryRetry(): void {
  if (INQUIRY_RETRY.timer !== undefined) {
    clearTimeout(INQUIRY_RETRY.timer)
    INQUIRY_RETRY.timer = undefined
  }
}

/** Whether the pane has a review whose cards may offer questions. */
function hasReview(ctx: AppContext): boolean {
  const s = ctx.s
  if (!s || !s.current) return true
  return s.current.phase === 'done' && s.current.items.length > 0
}

/** Asks again in five seconds unless another check or another review replaced this one. */
export function scheduleInquiryRetry(ctx: AppContext, check: Promise<InquiryAvailability>, retry: () => void): void {
  cancelInquiryRetry()
  if (!hasReview(ctx)) return
  INQUIRY_RETRY.timer = setTimeout(function () {
    INQUIRY_RETRY.timer = undefined
    if (ctx.inquiry.check !== check) return
    retry()
  }, INQUIRY_RETRY_MS)
}

/** The first card of the review on screen whose suggestion passes the test. */
export function itemWhere(ctx: AppContext, test: (suggestion: Suggestion) => boolean): Item | undefined {
  const items = ctx.s.current.items
  for (let i = 0; i < items.length; i++) if (test((items[i] as Item).suggestion)) return items[i]
  return undefined
}

/** Whether the card can send an alternative to its proposal field. */
function canUseAlternative(ctx: AppContext, item: Item): boolean {
  const state = ctx.s ? ctx.s.current : undefined
  return !!(
    ctx.s &&
    ctx.s.canUpdate &&
    item.status === 'marked' &&
    item.suggestion.type !== 'comment-only' &&
    item.target &&
    !(state && state.tracked)
  )
}

/** Whether the captured card and the card now are the same suggestion for keeping one conversation. */
export function sameConversationCard(card: Readonly<InquiryCard>, suggestion: Suggestion, initialText?: string): boolean {
  if (card.type !== suggestion.type) return false
  if (sameInquiryCard(card, suggestion)) return true
  return initialText !== undefined && sameInquiryCard(card, { ...suggestion, initialText: initialText })
}

/** A new in-memory conversation for one card. */
function sessionOf(ctx: AppContext, item: Item): InquirySession {
  const suggestion = item.suggestion
  const host = ctx.env.inquiries as AppContext['env']['inquiries'] & {
    readInquiry?: (cardId: string, suggestion: Suggestion) => InquiryDocument | Promise<InquiryDocument | undefined> | undefined
    inquiryProgress?: (progressId: string) => Promise<InquiryProgress | readonly InquiryStep[]>
    inquiryStop?: (progressId: string) => Promise<void>
  }
  const readInquiry = host.readInquiry
  const progressOf = host.inquiryProgress
  const stopOf = host.inquiryStop
  return new InquirySession(
    suggestion,
    inquiryExcerpt(suggestion),
    function (request) { return ctx.env.inquiries.inquire(request) },
    readInquiry ? function () { return readInquiry(suggestion.id, suggestion) } : undefined,
    {
      progress: function () { return ctx.inquiry.progress === true },
      alternatives: function () { return ctx.inquiry.alternatives === true },
      proposalText: function () { return ctx.inquiry.proposalText === true },
      models: ctx.inquiry.models as readonly InquiryModel[] | undefined,
      defaultModel: ctx.inquiry.defaultModel,
      ...(progressOf ? { progressOf: function (id: string) { return progressOf(id) } } : {}),
      ...(stopOf ? { stopOf: function (id: string) { return stopOf(id) } } : {}),
      onAnswered: function () {
        const flow = ctx.s && ctx.s.flow
        if (flow && flow.noteConsulted) flow.noteConsulted(suggestion.id)
      },
      later: function (run: () => void, ms: number) {
        const timer = setTimeout(run, ms)
        return function () { clearTimeout(timer) }
      },
      now: function () { return new Date().getTime() }
    }
  )
}

/** One card's panel over its session. */
function panelOf(ctx: AppContext, item: Item, session: InquirySession, onBack: () => void, onUseAlternative?: (text: string) => void) {
  return createInquiryPanel({
    item: item,
    session: session,
    onBack: onBack,
    onLayout: ctx.render,
    canAsk: function () { return ctx.inquiry.available === true && ctx.inquiry.checking !== true },
    initialText: item.initialText,
    canUseAlternative: canUseAlternative(ctx, item),
    onUseAlternative: onUseAlternative
  })
}

/** The signature of what a panel draws for one card. */
function panelKey(ctx: AppContext, item: Item, onUseAlternative?: (text: string) => void): string {
  const initial = item.initialText === undefined ? '\u0001' : item.initialText
  return [proposalText(item.suggestion), initial, canUseAlternative(ctx, item) ? '1' : '0', onUseAlternative ? '1' : '0'].join('\u0000')
}

/** A fresh session when the card changed before any question; otherwise the session with the conversation. */
function sessionAfterChange(ctx: AppContext, item: Item, previous: InquirySession): InquirySession {
  if (previous.history.length > 0 || previous.pending) return previous
  const next = sessionOf(ctx, item)
  if (previous.draft) next.edit(previous.draft)
  const model = previous.selectedModel
  if (model !== undefined && next.selectedModel !== model) next.chooseModel(model)
  return next
}

/** Brings one held entry up to date with the current card. */
function refreshEntry(ctx: AppContext, held: InquiryEntry, item: Item, key: string, onBack: () => void, onUseAlternative?: (text: string) => void): InquiryEntry {
  held.suggestion = item.suggestion
  held.session.setProposal(proposalText(item.suggestion))
  if (held.renderedKey === key) return held
  held.session = sessionAfterChange(ctx, item, held.session)
  held.panel.destroy()
  held.panel = panelOf(ctx, item, held.session, onBack, onUseAlternative)
  held.renderedKey = key
  return held
}

/** A card's questions, kept from an earlier visit in the same review or started now. */
export function entryOf(ctx: AppContext, item: Item, onBack: () => void, onUseAlternative?: (text: string) => void): InquiryEntry {
  const key = panelKey(ctx, item, onUseAlternative)
  const entries = ctx.inquiry.entries
  for (let i = 0; i < entries.length; i++) {
    const held = entries[i] as InquiryEntry
    if (held.suggestion.id === item.suggestion.id && sameConversationCard(held.session.card, item.suggestion, item.initialText)) return refreshEntry(ctx, held, item, key, onBack, onUseAlternative)
  }
  const session = sessionOf(ctx, item)
  const entry: InquiryEntry = {
    suggestion: item.suggestion,
    session: session,
    panel: panelOf(ctx, item, session, onBack, onUseAlternative),
    renderedKey: key
  }
  entries.push(entry)
  return entry
}

/** Adds the entry to the pending cards on screen. The rest of the pane is left alone: the author may be typing in it. */
export function addEntries(ctx: AppContext, onInquire: (id: string) => void): void {
  const cards = ctx.root.querySelectorAll('.card')
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i] as HTMLElement
    if (card.querySelector('.card-inquire') || card.querySelector('.field')) continue
    const id = card.getAttribute('data-suggestion-id') as string
    const item = itemWhere(ctx, function (suggestion) { return suggestion.id === id })
    const row = item && inquireRow({ canInquire: true, resolving: !!ctx.s.resolving[id], item: item }, { onInquire: onInquire })
    if (!row) continue
    const more = card.querySelector('.more')
    if (more) more.appendChild(row)
    else {
      const box = el('div', 'more')
      box.appendChild(row)
      card.appendChild(box)
    }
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
function focusEntry(root: HTMLElement, id: string): void {
  const cards = root.querySelectorAll('.card')
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i] as HTMLElement
    if (card.getAttribute('data-suggestion-id') !== id) continue
    const button = card.querySelector('.card-inquire .btn') as HTMLElement | null
    if (button) button.focus()
  }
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
