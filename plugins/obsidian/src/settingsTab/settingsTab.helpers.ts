import { SAVE_FAILED_MESSAGE, SAVE_INVALID_MESSAGE, SAVE_NETWORK_MESSAGE, SAVE_UNAUTHENTICATED_MESSAGE } from '@stylistic/design'

/** The text for a failed save: by what the hub answered, or that it did not answer. */
export function saveFailureMessage(error: unknown): string {
  const status = (error as { status?: number } | undefined)?.status
  if (status === 401) return SAVE_UNAUTHENTICATED_MESSAGE
  if (status === 400) return SAVE_INVALID_MESSAGE
  return status === undefined && error ? SAVE_NETWORK_MESSAGE : SAVE_FAILED_MESSAGE
}

/** Trims the instructions; a blank text becomes null, which clears them. */
export function normalizeInstructions(text: string): string | null {
  const trimmed = text.trim()
  return trimmed.length === 0 ? null : trimmed
}
