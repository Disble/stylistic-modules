import type { LedgerEntry } from '../domain/ledger/ledger.types'
import type { Item } from '../domain/item/item.types'
import type { Suggestion } from '../domain/suggestion/suggestion.types'
import { markdownFormatting, suggestionTag } from '@stylistic/core'
import type { ProposalOrigin } from '@stylistic/core'
import { RESOLVED_OUTSIDE_NOTE } from '@stylistic/design'
import { CONFLICT_UPDATE_MESSAGE } from '../domain/updateMessages/updateMessages.constants'
import type { FlowState, PublishContext } from './flow.types'

/** Whether the entry still waits for the author. */
function isOpen(entry: LedgerEntry): boolean {
  return entry.review.kind === 'pending' || entry.review.kind === 'resolution-requested'
}

/** The card a ledger entry stands for: the one the review had when it was last seen. */
export function itemOf(entry: LedgerEntry): Item {
  const item: Item = { suggestion: entry.suggestion, status: 'marked', tag: tagOf(entry.suggestion) }
  if (entry.target) item.target = entry.target
  if (entry.initialText !== undefined) item.initialText = entry.initialText
  if (entry.origin !== undefined) item.origin = entry.origin
  const review = entry.review
  switch (review.kind) {
    case 'apply-failed':
      item.status = 'failed'
      item.reason = review.reason
      item.message = review.message
      if (review.stage) item.stage = review.stage
      break
    case 'resolved':
      item.status = review.action === 'accept' ? 'accepted' : 'rejected'
      break
    case 'closed':
      item.status = 'closed'
      if (review.status === 'resolved-outside-stylistic') item.message = RESOLVED_OUTSIDE_NOTE
      else if (review.status === 'proposal-conflict') item.message = CONFLICT_UPDATE_MESSAGE
      break
    default:
      break
  }
  return item
}

/** The tag of the control that holds a suggestion's change. */
export function tagOf(suggestion: Suggestion): string {
  return suggestionTag(suggestion.type === 'comment-only' ? 'comment-only' : 'track-change', suggestion.id)
}

/** A copy of the item the screen can keep: later changes to the flow's own item never reach it. */
function copyItem(item: Item): Item {
  const copy: Item = { suggestion: item.suggestion, status: item.status, tag: item.tag }
  if (item.reason !== undefined) copy.reason = item.reason
  if (item.message !== undefined) copy.message = item.message
  if (item.stage !== undefined) copy.stage = item.stage
  if (item.target) copy.target = item.target
  if (item.initialText !== undefined) copy.initialText = item.initialText
  if (item.origin !== undefined) copy.origin = item.origin
  if (item.updateNotice !== undefined) copy.updateNotice = item.updateNotice
  return copy
}

/** The fields only a finished or marking review carries. */
function reviewFields(state: FlowState, context: PublishContext): Partial<FlowState> {
  const fields: Partial<FlowState> = {}
  if (state.phase !== 'done' && state.phase !== 'marking') return fields
  if (context.profile) fields.profile = context.profile
  if (context.chunkErrors > 0) fields.chunkErrors = context.chunkErrors
  if (context.fresh && state.phase === 'done') fields.fresh = true
  return fields
}

/** The state the screen receives: a copy, with what the flow keeps on the side added. */
export function snapshotOf(state: FlowState, context: PublishContext): FlowState {
  const copy: FlowState = { phase: state.phase, items: state.items.map(copyItem) }
  if (state.message !== undefined) copy.message = state.message
  if (state.progress) copy.progress = state.progress
  if (state.retry) copy.retry = state.retry
  if (state.phase === 'marking' && context.marking) copy.marking = context.marking
  if (context.selection) copy.selection = true
  if (state.reviewId !== undefined) copy.reviewId = state.reviewId
  if (state.tracked !== undefined) copy.tracked = state.tracked
  return { ...copy, ...reviewFields(state, context) }
}
import type { MarkReading } from '../word/word.types'

/** The proposal the card shows and asks the document to hold. */
export function proposalText(suggestion: Suggestion): string {
  if (suggestion.type === 'comment-only') return ''
  return suggestion.suggestedText === undefined ? '' : suggestion.suggestedText
}

/** Whether the mark proposes the text that marking `text` produces, format changes included. */
export function markProposes(reading: MarkReading, suggestion: Suggestion, text: string): boolean {
  if (!reading.present || suggestion.type === 'comment-only') return false
  const formatting = markdownFormatting(text, suggestion.anchor)
  if (formatting !== null) return reading.proposal === undefined || reading.proposal === text
  return reading.proposal === text
}

/** Whether the document mark is still the one the card shows, with the original text the card knows. */
export function markMatches(reading: MarkReading, suggestion: Suggestion, text: string, original?: string): boolean {
  if (!reading.present) return false
  if (original !== undefined && reading.originalText !== original) return false
  if (suggestion.type === 'comment-only') return reading.proposal === undefined
  return markProposes(reading, suggestion, text)
}

/** The other proposals a card knows about, for the Ctrl+Z case: the initial one and a checkpoint's. */
export function otherKnownProposals(entry: LedgerEntry | undefined, current: string): string[] {
  const out: string[] = []
  function add(text: string | undefined): void {
    if (text !== undefined && text !== current && out.indexOf(text) < 0) out.push(text)
  }
  if (!entry) return out
  add(entry.initialText)
  if (entry.update) {
    add(entry.update.from)
    add(entry.update.to)
  }
  return out
}

/** Which suggestion ids still have a tagged control in the document. */
export function presentControlIds(tags: string[]): { [id: string]: boolean } {
  const present: { [id: string]: boolean } = {}
  for (let i = 0; i < tags.length; i++) {
    const match = /^stylistic:(?:track-change|comment-only):(.+)$/.exec(tags[i] as string)
    if (match) present[match[1] as string] = true
  }
  return present
}

/** The cards a restored ledger draws, with the one-time recovery notices attached. */
export function restoredItems(entries: LedgerEntry[], notices: { [id: string]: string }): Item[] {
  const items = entries.map(itemOf)
  for (let i = 0; i < items.length; i++) {
    const item = items[i] as Item
    const notice = notices[item.suggestion.id]
    if (notice !== undefined) item.updateNotice = notice
  }
  return items
}

/** Whether any open entry of the ledger has a change Word tracked itself. */
export function hasOpenTracked(entries: LedgerEntry[]): boolean {
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i] as LedgerEntry
    if (entry.tracked && isOpen(entry)) return true
  }
  return false
}

/** What accept or reject reports about a changed proposal, when it is not the initial one. */
export function resolutionProposal(entry: LedgerEntry | undefined, suggestion: Suggestion): { text: string; origin: ProposalOrigin } | undefined {
  if (!entry || entry.initialText === undefined) return undefined
  const text = proposalText(suggestion)
  if (text === entry.initialText) return undefined
  return { text: text, origin: entry.origin || 'author' }
}
