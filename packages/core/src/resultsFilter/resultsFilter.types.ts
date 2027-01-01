/** Decision state a suggestion can be filtered by; cards confirming in Word have none. */
export type ResultsFilterState = 'pending' | 'accepted' | 'rejected' | 'failed'

/** The two filter groups: editorial category and decision state. */
export type ResultsFilterGroup = 'categories' | 'states'

/** Chosen filters: values inside a group add up, the two groups combine with AND. */
export type ResultsFilterSelection = Readonly<{
  categories: readonly string[]
  states: readonly ResultsFilterState[]
}>

/** One suggestion as the filters see it: its category and its decision state, if any. */
export type ResultsFilterCard = Readonly<{
  category: string
  state: ResultsFilterState | null
}>

/** Counts per known category key, every known category always present. */
type ResultsFilterCategoryCounts = Readonly<Record<string, number>>

/** Counts per decision state, every state always present. */
type ResultsFilterStateCounts = Readonly<Record<ResultsFilterState, number>>

/** Counts of both filter groups under a selection, with the Todas total of each group. */
export type ResultsFilterCounts = Readonly<{
  categoriesAll: number
  statesAll: number
  categories: ResultsFilterCategoryCounts
  states: ResultsFilterStateCounts
}>
