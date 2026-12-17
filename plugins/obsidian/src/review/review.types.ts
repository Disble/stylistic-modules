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
  status: CardStatus
  /** What the note read at the located range when the card was last located; the range must still read so to accept. */
  original?: string
  /** Why the card is not applied. */
  failure?: { reason: string; message: string }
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
