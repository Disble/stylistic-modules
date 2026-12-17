import type { Review } from '../review/review.types'
import type { ReviewsFile } from './reviewsFile.types'

/** A reviews file with no note in it. */
export function emptyReviews(): ReviewsFile {
  return { notes: {} }
}

/** Reads the file's text; anything that is not a reviews file reads as empty. */
export function parseReviews(text: string | undefined): ReviewsFile {
  if (!text) return emptyReviews()
  try {
    const parsed: unknown = JSON.parse(text)
    const notes = (parsed as { notes?: unknown } | null)?.notes
    return notes && typeof notes === 'object' ? { notes: notes as ReviewsFile['notes'] } : emptyReviews()
  } catch {
    return emptyReviews()
  }
}

/** The saved review of the note at `path`, if it has one. */
export function getReview(file: ReviewsFile, path: string): Review | undefined {
  return file.notes[path]
}

/** Saves `review` as the review of the note, replacing the one it had. */
export function putReview(file: ReviewsFile, path: string, review: Review): ReviewsFile {
  return { notes: { ...file.notes, [path]: review } }
}

/** Moves the saved review of the note at `from` to `to`; without a review at `from` nothing changes. */
export function moveReview(file: ReviewsFile, from: string, to: string): ReviewsFile {
  const review = file.notes[from]
  if (!review) return file
  const rest = Object.fromEntries(Object.entries(file.notes).filter(([path]) => path !== from))
  return { notes: { ...rest, [to]: review } }
}
