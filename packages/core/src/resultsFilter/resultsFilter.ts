import { KNOWN_CATEGORIES } from '../categories/categories.constants'
import {
  categoryIsChosen,
  isKnownResultsFilterCategory,
  normalizeResultsFilterCategory,
  orderFilterCategories,
  orderFilterStates,
  stateIsChosen
} from './resultsFilter.helpers'
import type {
  ResultsFilterCard,
  ResultsFilterCounts,
  ResultsFilterGroup,
  ResultsFilterSelection,
  ResultsFilterState
} from './resultsFilter.types'

/** Adds or removes one category, keeping the chosen ones in their fixed order. */
export function toggleResultsFilterCategory(
  selection: ResultsFilterSelection,
  category: string
): ResultsFilterSelection {
  const key = normalizeResultsFilterCategory(category)
  const remaining: string[] = []
  for (let index = 0; index < selection.categories.length; index++) {
    const chosen = normalizeResultsFilterCategory(selection.categories[index] as string)
    if (chosen !== key && remaining.indexOf(chosen) < 0) remaining.push(chosen)
  }
  if (!categoryIsChosen(selection.categories, category)) remaining.push(key)
  return { categories: orderFilterCategories(remaining), states: selection.states }
}

/** Adds or removes one state, keeping the chosen ones in their fixed order. */
export function toggleResultsFilterState(
  selection: ResultsFilterSelection,
  state: ResultsFilterState
): ResultsFilterSelection {
  const remaining: ResultsFilterState[] = []
  for (let index = 0; index < selection.states.length; index++) {
    const chosen = selection.states[index] as ResultsFilterState
    if (chosen !== state) remaining.push(chosen)
  }
  if (!stateIsChosen(selection.states, state)) remaining.push(state)
  return { categories: selection.categories, states: orderFilterStates(remaining) }
}

/** «Todas» of a group: clears that group and leaves the other one as it was. */
export function clearResultsFilterGroup(
  selection: ResultsFilterSelection,
  group: ResultsFilterGroup
): ResultsFilterSelection {
  if (group === 'categories') {
    return selection.categories.length === 0
      ? selection
      : { categories: [], states: selection.states }
  }
  return selection.states.length === 0
    ? selection
    : { categories: selection.categories, states: [] }
}

/** How many filters are chosen across both groups, for the «Filtros (n)» badge. */
export function countSelectedResultsFilters(selection: ResultsFilterSelection): number {
  return selection.categories.length + selection.states.length
}

/** Whether a card matches the selection: categories add up, states add up, the groups combine. */
export function matchesResultsFilter(
  card: ResultsFilterCard,
  selection: ResultsFilterSelection
): boolean {
  const categoryMatches =
    selection.categories.length === 0 || categoryIsChosen(selection.categories, card.category)
  const stateMatches =
    selection.states.length === 0 ||
    (card.state !== null && stateIsChosen(selection.states, card.state))
  return categoryMatches && stateMatches
}

/** Counts every category and state, each group respecting the other group's choice. */
export function countResultsFilters(
  cards: readonly ResultsFilterCard[],
  selection: ResultsFilterSelection
): ResultsFilterCounts {
  const categories: { [key: string]: number } = {}
  for (let index = 0; index < KNOWN_CATEGORIES.length; index++) {
    categories[(KNOWN_CATEGORIES[index] as { key: string }).key] = 0
  }
  const states = { pending: 0, accepted: 0, rejected: 0, failed: 0 }
  let categoriesAll = 0
  let statesAll = 0

  for (let index = 0; index < cards.length; index++) {
    const card = cards[index] as ResultsFilterCard
    const key = normalizeResultsFilterCategory(card.category)
    const categoryChosen =
      selection.categories.length === 0 || categoryIsChosen(selection.categories, card.category)
    const stateChosen =
      selection.states.length === 0 ||
      (card.state !== null && stateIsChosen(selection.states, card.state))

    if (stateChosen) {
      categoriesAll++
      if (isKnownResultsFilterCategory(key)) {
        categories[key] = (categories[key] as number) + 1
      }
    }
    if (categoryChosen) {
      statesAll++
      if (card.state !== null) {
        states[card.state] = states[card.state] + 1
      }
    }
  }

  return { categoriesAll, statesAll, categories, states }
}
