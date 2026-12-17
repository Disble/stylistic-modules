import type { AnalysisProfileId } from '@stylistic/core'
import type { Review } from '../review/review.types'

/** Reads and writes text files in the plugin's folder; a file that does not exist reads as undefined. */
export interface FileIO {
  read(name: string): Promise<string | undefined>
  write(name: string, text: string): Promise<void>
}

/** The plugin's own storage: each note's review, the analysis profile and the failure-reporting choice. */
export interface Store {
  loadReview(path: string): Promise<Review | undefined>
  saveReview(path: string, review: Review): Promise<void>
  /** Keeps the review of a renamed note under its new path. */
  moveReview(from: string, to: string): Promise<void>
  loadProfile(): Promise<AnalysisProfileId>
  saveProfile(profile: AnalysisProfileId): Promise<void>
  /** Whether suggestions that could not be placed are reported to the hub; on until the author turns it off. */
  loadReportFailures(): Promise<boolean>
  saveReportFailures(enabled: boolean): Promise<void>
}
