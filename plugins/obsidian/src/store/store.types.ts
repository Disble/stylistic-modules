import type { AnalysisProfileId } from '@stylistic/core'
import type { Review } from '../review/review.types'

/** Reads and writes text files in the plugin's folder; a file that does not exist reads as undefined. */
export interface FileIO {
  read(name: string): Promise<string | undefined>
  write(name: string, text: string): Promise<void>
}

/** The plugin's own storage: each note's review and the analysis profile. */
export interface Store {
  loadReview(path: string): Promise<Review | undefined>
  saveReview(path: string, review: Review): Promise<void>
  loadProfile(): Promise<AnalysisProfileId>
  saveProfile(profile: AnalysisProfileId): Promise<void>
}
