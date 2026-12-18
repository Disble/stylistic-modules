/** The failure reasons the shared card knows how to word; any other one is shown with its own message. */
export const KNOWN_FAILURE_REASONS = ['not-found', 'ambiguous', 'conflict', 'paragraph-changed', 'unsupported-paragraph-edit', 'covered-by-existing-cc', 'command-error'] as const

/** The reason the note's card uses when the note changed under an accepted suggestion; the shared card words it as a changed paragraph. */
export const TEXT_CHANGED_REASON = 'text-changed'

/** What the shared card shows for a card saved without a severity (a review saved before the hub's rating was kept). */
export const DEFAULT_SEVERITY = 'medium'
