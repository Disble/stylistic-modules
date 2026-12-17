/** One part of the text sent to the hub, as the split rule cuts it. */
export interface ChunkPiece {
  /** The paragraphs of the piece, joined by a blank line. Never empty. */
  text: string
  /** Where the piece starts in the original text. */
  startOffset: number
}
