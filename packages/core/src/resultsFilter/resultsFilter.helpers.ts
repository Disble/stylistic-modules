import { KNOWN_CATEGORIES } from '../categories/categories.constants'
import { RESULTS_FILTER_STATES } from './resultsFilter.constants'
import type { ResultsFilterState } from './resultsFilter.types'

/** Lowercase accented letters and their plain counterparts, ES5-safe (no String.normalize). */
const ACCENTED_LETTERS = 'áàäâãéèëêíìïîóòöôõúùüûñ'
const PLAIN_LETTERS = 'aaaaaeeeeiiiiooooouuuun'

/** Reduces a category name to its identity: trimmed, lowercase and without diacritics. */
export function normalizeResultsFilterCategory(category: string): string {
  const lower = category.trim().toLowerCase()
  let plain = ''
  for (let index = 0; index < lower.length; index++) {
    const char = lower.charAt(index)
    const accent = ACCENTED_LETTERS.indexOf(char)
    plain += accent >= 0 ? PLAIN_LETTERS.charAt(accent) : char
  }
  return plain
}

/** Whether a normalized category key is one of the known editorial categories. */
export function isKnownResultsFilterCategory(key: string): boolean {
  for (let index = 0; index < KNOWN_CATEGORIES.length; index++) {
    if ((KNOWN_CATEGORIES[index] as { key: string }).key === key) return true
  }
  return false
}

/** Whether a category name matches one of the chosen category keys, ignoring case and diacritics. */
export function categoryIsChosen(categories: readonly string[], category: string): boolean {
  const key = normalizeResultsFilterCategory(category)
  for (let index = 0; index < categories.length; index++) {
    if (normalizeResultsFilterCategory(categories[index] as string) === key) return true
  }
  return false
}

/** Whether a selection holds any state, or the given one is chosen. */
export function stateIsChosen(states: readonly ResultsFilterState[], state: ResultsFilterState): boolean {
  return states.indexOf(state) >= 0
}

/** Keeps the chosen categories in the fixed known order, any unknown one after them. */
export function orderFilterCategories(categories: readonly string[]): string[] {
  const ordered: string[] = []
  for (let index = 0; index < KNOWN_CATEGORIES.length; index++) {
    const key = (KNOWN_CATEGORIES[index] as { key: string }).key
    if (categories.indexOf(key) >= 0) ordered.push(key)
  }
  for (let index = 0; index < categories.length; index++) {
    const key = categories[index] as string
    if (ordered.indexOf(key) < 0) ordered.push(key)
  }
  return ordered
}

/** Keeps the chosen states in the fixed display order. */
export function orderFilterStates(states: readonly ResultsFilterState[]): ResultsFilterState[] {
  const ordered: ResultsFilterState[] = []
  for (let index = 0; index < RESULTS_FILTER_STATES.length; index++) {
    const state = RESULTS_FILTER_STATES[index] as ResultsFilterState
    if (states.indexOf(state) >= 0) ordered.push(state)
  }
  return ordered
}
