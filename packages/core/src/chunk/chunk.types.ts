/** One part of the text sent to the hub, as the split rule cuts it. */
export interface ChunkPiece {
  /** The paragraphs of the piece, joined by a blank line. Never empty. */
  text: string
  /** Where the piece starts when every separator before it counts as two characters. Not a position in the original text when a separator is wider (CRLF, extra blank lines). Nothing reads it today. */
  startOffset: number
}
