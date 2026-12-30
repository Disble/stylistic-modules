import type { ProposalOrigin, UpdateCheckpoint } from '@stylistic/core'

/** Where a card stands: waiting for the author, settled by the author, or not placed in the note. */
type CardStatus = 'pending' | 'accepted' | 'rejected' | 'not-applied'

/** One suggestion of a review and what became of it. */
export interface Card {
  id: string
  category: string
  type: 'track-change' | 'comment-only'
  context: string
  anchor: string
  /** The replacement; missing in a comment-only suggestion. */
  proposed?: string
  justification: string
  /** How serious the hub rated the suggestion; a review saved before this was kept has none. */
  severity?: 'high' | 'medium' | 'low'
  status: CardStatus
  /** What the note read at the located range when the card was last located; the range must still read so to accept. */
  original?: string
  /** Why the card is not applied. */
  failure?: { reason: string; message: string; stage?: 'context' | 'anchor' }
  /** The proposal before the first change, written then and removed when the initial one is restored. */
  initialText?: string
  /** Where the current proposal came from, when it is not the initial one. */
  origin?: ProposalOrigin
  /** The checkpoint of an update in progress, removed when the note matches it. */
  update?: UpdateCheckpoint
}

/** The suggestions of the last analysis of one note. */
export interface Review {
  /** The id the hub knows the note by. */
  documentId: string
  cards: Card[]
}

/** Where a pending card sits in the note's text. */
export interface Mark {
  id: string
  from: number
  to: number
}

/** A review and the marks of its pending cards. */
export interface Placement {
  review: Review
  marks: Mark[]
}

/** What accepting did: the review and the text to write over the card's range when it applies. */
export interface Acceptance {
  review: Review
  replacement?: string
}

/** The text the author selected in the note, and where it starts in the note's text. */
export interface Selection {
  from: number
  text: string
}

/** A card of an earlier review that stays, with the range its mark covers now. */
export interface KeptCard {
  card: Card
  range: { from: number; to: number }
}

/** A discarded card and the place it had in the review. */
export interface RemovedCard {
  card: Card
  index: number
}

/** What discarding did: the review and the cards it took out. */
export interface Discarded {
  review: Review
  removed: RemovedCard[]
}
