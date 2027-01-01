import type { ResultsFilterSelection, ResultsFilterState } from './resultsFilter.types'

/** The decision states a suggestion can be filtered by, in the display order. */
export const RESULTS_FILTER_STATES: ReadonlyArray<ResultsFilterState> = ['pending', 'accepted', 'rejected', 'failed']

/** A selection with nothing chosen in either group: every suggestion shows. */
export const NO_RESULTS_FILTER: ResultsFilterSelection = { categories: [], states: [] }
