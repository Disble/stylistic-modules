/** What the chips filter the cards by: all of them, one severity, or one outcome. */
export type Filter = 'all' | 'high' | 'medium' | 'low' | 'accepted' | 'rejected' | 'failed'

/** How many cards each filter shows. */
export type FilterCounts = Record<Filter, number>

/** One chip of the filter bar. */
export interface Chip {
  filter: Filter
  label: string
  count: number
  ariaLabel: string
}
