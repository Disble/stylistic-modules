/** Where the pending proposal came from, so the hub learns from the text the author accepted. */
export type ProposalOrigin = 'alternative' | 'author'

/** What updating a pending suggestion did. */
export type UpdateOutcome = { status: 'updated' } | { status: 'failed' }
