import type { Review } from '../review/review.types'

/** What the plugin keeps in its reviews file: the last review of each note, by the note's vault path. */
export interface ReviewsFile {
  notes: { [path: string]: Review }
}
