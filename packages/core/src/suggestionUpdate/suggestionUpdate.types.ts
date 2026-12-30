/** Where the pending proposal came from, so the hub learns from the text the author accepted. */
export type ProposalOrigin = 'alternative' | 'author'

/** The checkpoint of an update in progress, stored in the review entry until the document matches it. */
export interface UpdateCheckpoint {
  from: string
  to: string
}

/** What updating a pending suggestion did. */
export type UpdateOutcome =
  | { status: 'updated' }
  | { status: 'conflict'; text?: string }
  | { status: 'failed' }
