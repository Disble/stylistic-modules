/** A section of the results list. */
export type CardGroup = 'active' | 'processed' | 'failed'

/** How far the review has gone. */
export interface ReviewProgress {
  applied: number
  resolved: number
  remaining: number
  notFound: number
  failedOther: number
  chunkErrors: number
}
