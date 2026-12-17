import { ANALYSIS_PROFILE_STORAGE_KEY, APPLY_FAILURE_REPORTING_STORAGE_KEY, DEFAULT_PROFILE, PROFILES, SWITCH_DEFAULT, SWITCH_OFF, SWITCH_ON } from '@stylistic/core'
import type { AnalysisProfileId } from '@stylistic/core'
import type { Review } from '../review/review.types'
import { getReview, moveReview, parseReviews, putReview } from '../reviewsFile/reviewsFile'
import { REVIEWS_FILE } from './store.constants'
import { changePreferences, readPreferences } from './store.helpers'
import type { FileIO, Store } from './store.types'

/** The plugin's own storage: each note's review and the analysis profile. Writes go one after another. */
export function createStore(io: FileIO): Store {
  let queue: Promise<unknown> = Promise.resolve()
  const serial = <T>(run: () => Promise<T>): Promise<T> => {
    const next = queue.then(run, run)
    queue = next.catch(() => undefined)
    return next
  }

  return {
    loadReview: async (path: string): Promise<Review | undefined> => getReview(parseReviews(await io.read(REVIEWS_FILE)), path),
    saveReview: (path: string, review: Review): Promise<void> =>
      serial(async () => io.write(REVIEWS_FILE, JSON.stringify(putReview(parseReviews(await io.read(REVIEWS_FILE)), path, review)))),
    moveReview: (from: string, to: string): Promise<void> =>
      serial(async () => io.write(REVIEWS_FILE, JSON.stringify(moveReview(parseReviews(await io.read(REVIEWS_FILE)), from, to)))),
    loadProfile: async (): Promise<AnalysisProfileId> => {
      const stored = (await readPreferences(io))[ANALYSIS_PROFILE_STORAGE_KEY]
      return PROFILES.find((profile) => profile.id === stored)?.id ?? DEFAULT_PROFILE
    },
    saveProfile: (profile: AnalysisProfileId): Promise<void> => serial(() => changePreferences(io, { [ANALYSIS_PROFILE_STORAGE_KEY]: profile })),
    loadReportFailures: async (): Promise<boolean> => {
      const stored = (await readPreferences(io))[APPLY_FAILURE_REPORTING_STORAGE_KEY]
      return stored === SWITCH_ON ? true : stored === SWITCH_OFF ? false : SWITCH_DEFAULT
    },
    saveReportFailures: (enabled: boolean): Promise<void> => serial(() => changePreferences(io, { [APPLY_FAILURE_REPORTING_STORAGE_KEY]: enabled ? SWITCH_ON : SWITCH_OFF }))
  }
}
