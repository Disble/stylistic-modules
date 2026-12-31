import type { ProposalOrigin, UpdateCheckpoint, UpdateOutcome } from '@stylistic/core'
import { decideRecovery } from '@stylistic/core'
import type { Item } from '../domain/item/item.types'
import type { Suggestion } from '../domain/suggestion/suggestion.types'
import type { LedgerEntry } from '../domain/ledger/ledger.types'
import type { Change, Target } from '../domain/target/target.types'
import type { Meta } from '../../lib/revise/revise.types'
import type { MarkReading } from '../word/word.types'
import type { UpdateHost } from './flow.update.types'
import { itemOf, proposalText, markProposes, markMatches, tagOf } from './flow.helpers'
import { resolveSubtype } from '../domain/subtype/subtype'
import { copyEntry } from '../domain/ledger/ledger.helpers'
import { finishUpdate, startUpdate, undoUpdate } from '../domain/ledger/ledger'
import { buildStylisticCommentContent } from '../domain/comment/comment'
import { AUTHOR } from './flow.constants'

/** Applies a change to one ledger entry; returns whether the suggestion was there. */
function mutateEntry(host: UpdateHost, suggestionId: string, change: (entry: LedgerEntry) => void): LedgerEntry | undefined {
  let updated: LedgerEntry | undefined
  const next = host.entries().map(function (entry) {
    if (entry.suggestion.id !== suggestionId) return entry
    const copy = copyEntry(entry)
    change(copy)
    updated = copy
    return copy
  })
  host.setEntries(next)
  return updated
}

/** The entry of one suggestion in the ledger. */
function findEntry(entries: LedgerEntry[], suggestionId: string): LedgerEntry | undefined {
  for (let i = 0; i < entries.length; i++) if ((entries[i] as LedgerEntry).suggestion.id === suggestionId) return entries[i]
  return undefined
}

/** Replaces only one entry, leaving every unrelated entry as it is. */
function replaceEntry(host: UpdateHost, suggestionId: string, entry: LedgerEntry): void {
  host.setEntries(host.entries().map(function (current) {
    return current.suggestion.id === suggestionId ? copyEntry(entry) : current
  }))
}

/** Brings the card of one entry in line with the ledger. */
function syncCard(host: UpdateHost, suggestionId: string): void {
  const entry = findEntry(host.entries(), suggestionId)
  if (!entry) return
  const card = itemOf(entry)
  const current = host.state()
  host.setState({
    ...current,
    items: current.items.map(function (item) { return item.suggestion.id === suggestionId ? card : item })
  })
}

/** Puts a text into an entry and cleans the initial fields when it is the initial proposal. */
function setEntryProposal(entry: LedgerEntry, text: string, initial: string): void {
  entry.suggestion = { ...entry.suggestion, suggestedText: text } as Suggestion
  if (text === initial) {
    delete entry.initialText
    delete entry.origin
  }
}

/** Reads the mark under a card without comparing it. */
export function readMarking(host: UpdateHost, item: Item): Promise<MarkReading> {
  return host.ports.readMark(item.tag, item.target, !!host.state().tracked)
}

/** The conflict outcome of a reading: takes the known proposal the document holds when there is one. */
export function conflictOf(host: UpdateHost, item: Item, reading: MarkReading, allowed: string[]): { status: 'conflict'; text?: string } {
  const current = proposalText(item.suggestion)
  let found: string | undefined
  for (let i = 0; i < allowed.length; i++) {
    const candidate = allowed[i] as string
    if (candidate !== current && markProposes(reading, item.suggestion, candidate)) {
      found = candidate
      break
    }
  }
  if (found === undefined) return { status: 'conflict' }
  mutateEntry(host, item.suggestion.id, function (entry) {
    const initial = entry.initialText !== undefined ? entry.initialText : proposalText(entry.suggestion)
    setEntryProposal(entry, found as string, initial)
  })
  syncCard(host, item.suggestion.id)
  host.publish()
  void host.persist().then(undefined, function () {})
  return { status: 'conflict', text: found }
}

/** What the recovery decision needs to know about the current mark. */
function recoveryFound(reading: MarkReading, suggestion: Suggestion, checkpoint: UpdateCheckpoint): { proposal?: string; original: 'intact' | 'changed' | 'unknown' } {
  const found: { proposal?: string; original: 'intact' | 'changed' | 'unknown' } = { original: reading.original }
  if (!reading.present) return found
  if (reading.proposal !== undefined) found.proposal = reading.proposal
  else if (markProposes(reading, suggestion, checkpoint.from)) found.proposal = checkpoint.from
  else if (markProposes(reading, suggestion, checkpoint.to)) found.proposal = checkpoint.to
  else if (reading.originalText !== undefined) found.proposal = reading.originalText
  return found
}

/** Closes an interrupted update that conflicts with the document, clearing its checkpoint. */
function closeProposalConflict(host: UpdateHost, suggestionId: string): void {
  mutateEntry(host, suggestionId, function (current) {
    delete current.update
    current.review = { kind: 'closed', status: 'proposal-conflict' }
  })
}

/** Recovers one entry with an update checkpoint from what the document holds. */
export function recoverEntry(host: UpdateHost, suggestionId: string): Promise<'finish' | 'undo' | 'put-back' | 'conflict' | 'none'> {
  const found = findEntry(host.entries(), suggestionId)
  if (!found || !found.update) return Promise.resolve('none')
  const checkpoint: UpdateCheckpoint = found.update
  const suggestion = found.suggestion
  const tag = tagOf(suggestion)
  const state = host.state()
  return host.ports.readMark(tag, found.target, !!state.tracked).then(function (reading) {
    const action = decideRecovery(checkpoint, recoveryFound(reading, suggestion, checkpoint))
    if (action === 'conflict') {
      closeProposalConflict(host, suggestionId)
      return 'conflict'
    }
    if (action === 'finish') {
      host.setEntries(finishUpdate(host.entries(), suggestionId))
      return 'finish'
    }
    if (action === 'undo') {
      host.setEntries(undoUpdate(host.entries(), suggestionId))
      return 'undo'
    }
    if (!found.target) {
      closeProposalConflict(host, suggestionId)
      return 'conflict'
    }
    const restored = { ...suggestion, suggestedText: checkpoint.from } as Suggestion
    const restoredSubtype = resolveSubtype(restored)
    const change: Change = restoredSubtype.kind === 'replace'
      ? { kind: 'replace', text: restoredSubtype.text, tag: tag }
      : { kind: restoredSubtype.kind === 'comment' ? 'replace' : restoredSubtype.kind, tag: tag }
    if (host.ports.settings().insertWordComments) change.comment = buildStylisticCommentContent(suggestion.category, suggestion.justification)
    const meta: Meta = { author: AUTHOR, date: host.ports.now().toISOString() }
    return host.ports.apply(found.target, change, meta, false).then(function () {
      host.setEntries(undoUpdate(host.entries(), suggestionId))
      return 'put-back'
    }, function () {
      closeProposalConflict(host, suggestionId)
      return 'conflict'
    })
  }, function () {
    closeProposalConflict(host, suggestionId)
    return 'conflict'
  })
}

/** Writes the checkpoint before changing the mark, with the initial proposal kept if this is the first change. */
function beginCheckpoint(host: UpdateHost, suggestionId: string, checkpoint: UpdateCheckpoint, origin: ProposalOrigin): Promise<void> {
  host.setEntries(startUpdate(host.entries(), suggestionId, checkpoint.from, checkpoint.to, origin))
  syncCard(host, suggestionId)
  return host.persist()
}

/** Writes the resulting proposal and clears the checkpoint. */
function finishProposal(host: UpdateHost, suggestionId: string): void {
  host.setEntries(finishUpdate(host.entries(), suggestionId))
  syncCard(host, suggestionId)
}

/** Restores a failed write and reports whether the document ended with the new text. */
function recoverFailedUpdate(host: UpdateHost, suggestionId: string): Promise<'updated' | 'failed'> {
  return recoverEntry(host, suggestionId).then(function (action) {
    syncCard(host, suggestionId)
    host.publish()
    return host.persist().then(function () {
      return action === 'finish' ? 'updated' : 'failed'
    }, function () {
      return 'failed'
    })
  })
}

/** The origin an update keeps: one that came from the inquiry stays alternative. */
function originFor(entries: LedgerEntry[], suggestionId: string, origin: ProposalOrigin | undefined): ProposalOrigin {
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i] as LedgerEntry
    if (entry.suggestion.id === suggestionId && entry.origin === 'alternative') return 'alternative'
  }
  return origin || 'author'
}

/** Changes a pending proposal, writes the checkpoint first and recovers a failed write. */
export function runUpdate(host: UpdateHost, suggestionId: string, text: string, origin?: ProposalOrigin): Promise<UpdateOutcome> {
  const item = host.find(suggestionId)
  const state = host.state()
  if (!item || state.tracked || item.status !== 'marked' || item.suggestion.type === 'comment-only' || !item.target) {
    return Promise.resolve({ status: 'failed' })
  }
  const from = proposalText(item.suggestion)
  if (from === text) return Promise.resolve({ status: 'updated' })
  const allowed = [from, text]
  const entries = host.entries()
  let initial = from
  for (let i = 0; i < entries.length; i++) if ((entries[i] as LedgerEntry).suggestion.id === suggestionId && (entries[i] as LedgerEntry).initialText !== undefined) initial = (entries[i] as LedgerEntry).initialText as string
  if (allowed.indexOf(initial) < 0) allowed.push(initial)
  return readMarking(host, item).then(function (reading) {
    const expectedOriginal = item.target && item.target.text !== undefined ? item.target.text : undefined
    if (!markMatches(reading, item.suggestion, from, expectedOriginal)) return conflictOf(host, item, reading, allowed)
    const effective = originFor(entries, suggestionId, origin)
    const beforeEntry = copyEntry(findEntry(host.entries(), suggestionId) as LedgerEntry)
    return beginCheckpoint(host, suggestionId, { from: from, to: text }, effective).then(function () {
      const checkpointEntry = copyEntry(findEntry(host.entries(), suggestionId) as LedgerEntry)
      const next = { ...item.suggestion, suggestedText: text } as Suggestion
      const subtype = resolveSubtype(next)
      const change: Change = subtype.kind === 'replace'
        ? { kind: 'replace', text: subtype.text, tag: item.tag }
        : { kind: subtype.kind === 'comment' ? 'replace' : subtype.kind, tag: item.tag }
      if (reading.hasComment) change.comment = buildStylisticCommentContent(item.suggestion.category, item.suggestion.justification)
      const meta: Meta = { author: AUTHOR, date: host.ports.now().toISOString() }
      return host.ports.updateMark(item.tag, item.target as Target, change, meta).then(function () {
        finishProposal(host, suggestionId)
        return host.persist().then(function () {
          host.publish()
          return { status: 'updated' as const }
        }, function () {
          replaceEntry(host, suggestionId, checkpointEntry)
          syncCard(host, suggestionId)
          host.publish()
          return { status: 'failed' as const }
        })
      }, function () {
        return recoverFailedUpdate(host, suggestionId).then(function (status) {
          return { status: status }
        })
      })
    }, function () {
      replaceEntry(host, suggestionId, beforeEntry)
      syncCard(host, suggestionId)
      host.publish()
      return { status: 'failed' as const }
    })
  })
}
