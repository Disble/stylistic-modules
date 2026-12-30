/** One run of a word comparison: unchanged text or a change with what leaves and enters. */
export interface WordChangeRun {
  equal: string
  removed: string
  added: string
}
