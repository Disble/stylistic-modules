import type { LedgerEntry } from '../domain/ledger/ledger.types'
import type { Item } from '../domain/item/item.types'
import type { Suggestion } from '../domain/suggestion/suggestion.types'
import { suggestionTag } from '@stylistic/core'
import type { ProposalOrigin } from '@stylistic/core'
import { RESOLVED_OUTSIDE_NOTE } from '@stylistic/design'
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
  if (state.tracked !== undefined) copy.tracked = state.tracked
  return { ...copy, ...reviewFields(state, context) }
}
import { resolveSubtype } from '../domain/subtype/subtype'
import type { MarkReading } from '../word/word.types'

/** The proposal the card shows and asks the document to hold. */
export function proposalText(suggestion: Suggestion): string {
  if (suggestion.type === 'comment-only') return ''
  const subtype = resolveSubtype(suggestion)
  if (subtype.kind === 'bold' || subtype.kind === 'italic') return suggestion.anchor
  return suggestion.suggestedText === undefined ? '' : suggestion.suggestedText
}

/** Whether the document mark is still the one the card shows. */
export function markMatches(reading: MarkReading, suggestion: Suggestion): boolean {
  if (!reading.present) return false
  if (reading.originalText !== suggestion.anchor) return false
  if (suggestion.type === 'comment-only') return reading.proposal === undefined
  const subtype = resolveSubtype(suggestion)
  if (subtype.kind === 'bold' || subtype.kind === 'italic') return reading.proposal === undefined || reading.proposal === suggestion.anchor
  return reading.proposal === proposalText(suggestion)
}

/** What the document proposes now when the reading still holds a text the card can show. */
export function documentProposal(reading: MarkReading, suggestion: Suggestion): string | undefined {
  if (!reading.present) return undefined
  if (reading.proposal !== undefined) return reading.proposal
  if (suggestion.type !== 'comment-only') {
    const subtype = resolveSubtype(suggestion)
    if ((subtype.kind === 'bold' || subtype.kind === 'italic') && reading.originalText !== undefined) return reading.originalText
  }
  return undefined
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
