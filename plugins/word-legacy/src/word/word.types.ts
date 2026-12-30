/** What the document currently holds for one suggestion mark. */
export interface MarkReading {
  /** Whether the mark is still in the document. */
  present: boolean
  /** The text the mark proposes; empty for a deletion; absent for a comment mark or a missing mark. */
  proposal?: string
  /** The author's original text under the mark, as the mark carries it. */
  originalText?: string
  /** For a missing mark: whether the original text at the expected place is intact, changed or unknown. */
  original: 'intact' | 'changed' | 'unknown'
  /** Whether the mark carries a comment reference. */
  hasComment?: boolean
}
