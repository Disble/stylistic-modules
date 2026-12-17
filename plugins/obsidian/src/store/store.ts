import { ANALYSIS_PROFILE_STORAGE_KEY, DEFAULT_PROFILE, PROFILES } from '@stylistic/core'
import type { AnalysisProfileId } from '@stylistic/core'
import type { Review } from '../review/review.types'
import { getReview, parseReviews, putReview } from '../reviewsFile/reviewsFile'
import { PREFERENCES_FILE, REVIEWS_FILE } from './store.constants'
import type { FileIO } from './store.types'

/** The plugin's own storage: each note's review and the analysis profile. Writes go one after another. */
export function createStore(io: FileIO) {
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
    loadProfile: async (): Promise<AnalysisProfileId> => {
      try {
        const stored = (JSON.parse((await io.read(PREFERENCES_FILE)) ?? '{}') as Record<string, unknown>)[ANALYSIS_PROFILE_STORAGE_KEY]
        return PROFILES.find((profile) => profile.id === stored)?.id ?? DEFAULT_PROFILE
      } catch {
        return DEFAULT_PROFILE
      }
    },
    saveProfile: (profile: AnalysisProfileId): Promise<void> =>
      serial(async () => io.write(PREFERENCES_FILE, JSON.stringify({ [ANALYSIS_PROFILE_STORAGE_KEY]: profile })))
  }
}

export type Store = ReturnType<typeof createStore>
