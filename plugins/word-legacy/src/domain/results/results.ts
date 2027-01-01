// What the results screen derives from the flow's items: groups, filter cards, counts and the sentences the main
// add-in writes about them (ResultsPanelStore, ResultsSummaryChips, SuggestionProgressSummary, ResultsSummaryStrip).
import { countResultsFilters, matchesResultsFilter } from '@stylistic/core'
import type { ResultsFilterCard, ResultsFilterCounts, ResultsFilterSelection } from '@stylistic/core'
import type { Item } from '../item/item.types'
import type { CardGroup, ReviewProgress } from './results.types'
import {
  buildApplyStatusMessage,
  buildDiscardToastMessage,
  buildResultsStripCopy,
  buildReviewProgressProblems,
  buildReviewProgressSummary
} from '@stylistic/design'
import { GROUP_ORDER } from './results.constants'
import { filterStateOf } from './results.helpers'
export { filterStateOf } from './results.helpers'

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

/** One card as the filters see it: its category and its decision state, if any. */
export function filterCardOf(item: Item, resolving: { [id: string]: boolean }): ResultsFilterCard {
  return { category: item.suggestion.category, state: filterStateOf(item, resolving) }
}

/** Counts every category and state under the selection (the shared core countResultsFilters). */
export function countFilters(
  items: Item[],
  resolving: { [id: string]: boolean },
  selection: ResultsFilterSelection
): ResultsFilterCounts {
  const cards: ResultsFilterCard[] = []
  for (let i = 0; i < items.length; i++) cards.push(filterCardOf(items[i] as Item, resolving))
  return countResultsFilters(cards, selection)
}

/** The items the selection shows, using the shared core matching rules. */
export function filterItems(
  items: Item[],
  resolving: { [id: string]: boolean },
  selection: ResultsFilterSelection
): Item[] {
  if (selection.categories.length === 0 && selection.states.length === 0) return items
  return items.filter(function (item) {
    return matchesResultsFilter(filterCardOf(item, resolving), selection)
  })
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
