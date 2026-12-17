// What the results screen derives from the flow's items: groups, chips, counts and the sentences the main add-in
// writes about them (ResultsPanelStore, ResultsSummaryChips, SuggestionProgressSummary, ResultsSummaryStrip).
import type { Item } from '../item/item.types'
import type { CardGroup, Filter, Chip, ChipSpec, ReviewProgress } from './results.types'
import {
  buildApplyStatusMessage,
  buildDiscardToastMessage,
  buildResultsStripCopy,
  buildReviewProgressProblems,
  buildReviewProgressSummary
} from '@stylistic/design'
import { GROUP_ORDER, CHIP_SPECS } from './results.constants'
import { severityBucket } from './results.helpers'

/** The group a card belongs to. */
export function groupOf(item: Item): CardGroup {
  if (item.status === 'failed') return 'failed'
  if (item.status === 'accepted' || item.status === 'rejected' || item.status === 'closed') return 'processed'
  return 'active'
}

/** `resolving` holds the cards whose resolution Word has not confirmed yet: they already sit among the reviewed. */
export function groupOfCard(item: Item, resolving: { [id: string]: boolean }): CardGroup {
  return resolving[item.suggestion.id] ? 'processed' : groupOf(item)
}

/** Orders cards by group, keeping each group's own order. */
export function sortByGroup(items: Item[], resolving: { [id: string]: boolean }): Item[] {
  const out: Item[] = []
  for (let g = 0; g < GROUP_ORDER.length; g++) {
    for (let i = 0; i < items.length; i++) if (groupOfCard(items[i] as Item, resolving) === GROUP_ORDER[g]) out.push(items[i] as Item)
  }
  return out
}

/** The chip bucket a card counts in. A card Word has not confirmed keeps its severity. */
export function bucketOf(item: Item, resolving: { [id: string]: boolean }): Filter {
  if (item.status === 'failed') return 'failed'
  if (resolving[item.suggestion.id]) return severityBucket(item)
  if (item.status === 'accepted') return 'accepted'
  if (item.status === 'rejected') return 'rejected'
  if (item.status === 'closed') return 'failed'
  return severityBucket(item)
}

/** How many cards each filter shows. */
export function countBuckets(items: Item[], resolving: { [id: string]: boolean }): { [filter: string]: number } {
  const counts: { [filter: string]: number } = { all: items.length, high: 0, medium: 0, low: 0, accepted: 0, rejected: 0, failed: 0 }
  for (let i = 0; i < items.length; i++) counts[bucketOf(items[i] as Item, resolving)] = (counts[bucketOf(items[i] as Item, resolving)] || 0) + 1
  return counts
}

/** The chips to draw: "all" always, the others only while their bucket holds something. */
export function buildChips(counts: { [filter: string]: number }, summary: string): Chip[] {
  const chips: Chip[] = []
  for (let i = 0; i < CHIP_SPECS.length; i++) {
    const spec = CHIP_SPECS[i] as ChipSpec
    const count = counts[spec.filter] || 0
    if (spec.filter !== 'all' && count === 0) continue
    // The "all" chip also carries the progress sentence: a screen reader reads where the review stands.
    const base = spec.ariaPrefix + ' (' + count + ')'
    chips.push({ filter: spec.filter, label: spec.label, count: count, ariaLabel: spec.filter === 'all' && summary ? base + '. ' + summary : base, tone: spec.tone })
  }
  return chips
}

/** The items the filter shows. */
export function filterItems(items: Item[], filter: Filter, resolving: { [id: string]: boolean }): Item[] {
  if (filter === 'all') return items
  return items.filter(function (item) {
    return bucketOf(item, resolving) === filter
  })
}

/** An empty filter falls back to "all", so the user is never left looking at a chip that no longer exists. */
export function effectiveFilter(filter: Filter, counts: { [filter: string]: number }): Filter {
  return filter === 'all' || (counts[filter] || 0) > 0 ? filter : 'all'
}

/** The progress of the review over the items: applied are the ones that reached Word. */
export function progressOf(items: Item[], resolving: { [id: string]: boolean }, chunkErrors: number): ReviewProgress {
  const progress: ReviewProgress = { applied: 0, resolved: 0, remaining: 0, notFound: 0, failedOther: 0, chunkErrors: chunkErrors }
  for (let i = 0; i < items.length; i++) {
    const item = items[i] as Item
    if (item.status === 'failed') {
      if (item.reason === 'not-found') progress.notFound++
      else progress.failedOther++
      continue
    }
    progress.applied++
    if (!resolving[item.suggestion.id] && (item.status === 'accepted' || item.status === 'rejected' || item.status === 'closed')) progress.resolved++
    else progress.remaining++
  }
  return progress
}

/** The sentence under the chips: how much review work remains (buildSuggestionProgressSummaryText). */
export function summaryText(progress: ReviewProgress, isSelection: boolean): string {
  return (
    buildReviewProgressSummary(isSelection, progress.applied, progress.resolved, progress.remaining) +
    buildReviewProgressProblems({ notFound: progress.notFound, failedOther: progress.failedOther, chunkErrors: progress.chunkErrors })
  )
}

/** Whether every card is settled: the review can be closed. */
export function isReviewFinished(items: Item[], resolving: { [id: string]: boolean }): boolean {
  let any = false
  for (let i = 0; i < items.length; i++) {
    const item = items[i] as Item
    if (item.status === 'marked' || item.status === 'pending' || resolving[item.suggestion.id]) return false
    any = true
  }
  return any
}

/** The green strip's two lines: how many changes were marked and how the style profile stands. */
export function stripCopy(markedCount: number, profile: string | undefined): { title: string; note: string } {
  return buildResultsStripCopy(markedCount, profile)
}

/** The status bar's message for an analysis that has just been marked (buildApplyStatusMessage). */
export function applyStatusMessage(items: Item[], isSelection: boolean): string {
  const counts = { success: 0, notFound: 0, failedOther: 0 }
  for (let i = 0; i < items.length; i++) {
    const item = items[i] as Item
    if (item.status !== 'failed') counts.success++
    else if (item.reason === 'not-found') counts.notFound++
    else counts.failedOther++
  }
  return buildApplyStatusMessage(counts, isSelection)
}

/** The toast text after cards were discarded. */
export function discardToastMessage(count: number): string {
  return buildDiscardToastMessage(count)
}
