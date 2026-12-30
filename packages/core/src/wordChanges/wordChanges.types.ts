/** One run of a word comparison: unchanged text or a change with what leaves and enters. */
export interface WordChangeRun {
  equal: string
  removed: string
  added: string
}

/** One segment a panel draws in order around a word comparison. */
export interface WordChangeSegment {
  kind: 'equal' | 'removed' | 'added'
  text: string
}
