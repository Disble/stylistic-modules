import type { ProposalOrigin, UpdateOutcome } from '@stylistic/core'
import type { Suggestion } from '../domain/suggestion/suggestion.types'
import type { LedgerEntry } from '../domain/ledger/ledger.types'
import type { Change, Target } from '../domain/target/target.types'
import type { Meta } from '../../lib/revise/revise.types'
import type { UpdateHost } from './flow.update.types'
import { itemOf, proposalText } from './flow.helpers'
import { resolveSubtype } from '../domain/subtype/subtype'
import { recordUpdate } from '../domain/ledger/ledger'
import { buildStylisticCommentContent } from '../domain/comment/comment'
import { AUTHOR } from './flow.constants'

/** Brings the card of one entry in line with the ledger. */
function syncCard(host: UpdateHost, suggestionId: string): void {
  let entry: LedgerEntry | undefined
  const entries = host.entries()
  for (let i = 0; i < entries.length; i++) if ((entries[i] as LedgerEntry).suggestion.id === suggestionId) entry = entries[i]
  if (!entry) return
  const card = itemOf(entry)
  const current = host.state()
  host.setState({
    ...current,
    items: current.items.map(function (item) { return item.suggestion.id === suggestionId ? card : item })
  })
}

/** Changes a pending proposal with one host write; a failed write reports failed and changes nothing. */
export function runUpdate(host: UpdateHost, suggestionId: string, text: string, origin?: ProposalOrigin): Promise<UpdateOutcome> {
  const item = host.find(suggestionId)
  const state = host.state()
  if (!item || state.tracked || item.status !== 'marked' || item.suggestion.type === 'comment-only' || !item.target) {
    return Promise.resolve({ status: 'failed' })
  }
  if (proposalText(item.suggestion) === text) return Promise.resolve({ status: 'updated' })
  const target = item.target as Target
  return host.ports.readMark(item.tag, target, false).then(function (reading) {
    const next = { ...item.suggestion, suggestedText: text } as Suggestion
    const subtype = resolveSubtype(next)
    const change: Change = subtype.kind === 'replace'
      ? { kind: 'replace', text: subtype.text, tag: item.tag }
      : { kind: subtype.kind === 'comment' ? 'replace' : subtype.kind, tag: item.tag }
    if (reading.hasComment) change.comment = buildStylisticCommentContent(item.suggestion.category, item.suggestion.justification)
    const meta: Meta = { author: AUTHOR, date: host.ports.now().toISOString() }
    return host.ports.updateMark(item.tag, target, change, meta).then(function () {
      host.setEntries(recordUpdate(host.entries(), suggestionId, text, origin))
      syncCard(host, suggestionId)
      host.publish()
      void host.persist()
      return { status: 'updated' as const }
    }, function () {
      return { status: 'failed' as const }
    })
  }, function () {
    return { status: 'failed' as const }
  })
}
