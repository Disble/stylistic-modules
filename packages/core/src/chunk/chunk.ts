import { MAX_CHUNK_SIZE, PARAGRAPH_BREAK, CHUNK_PARAGRAPH_JOINER } from './chunk.constants'
import { separatorLengthAt } from './chunk.helpers'
import type { ChunkPiece } from './chunk.types'

/**
 * Splits the analysis text at paragraph boundaries and rejoins paragraphs with a blank line while
 * a piece stays within `maxChunkSize`. A paragraph is never split; one longer than the limit is a piece
 * of its own. Blank text yields no pieces, and a piece is never empty.
 */
export function splitIntoChunks(text: string, maxChunkSize: number = MAX_CHUNK_SIZE): ChunkPiece[] {
  if (!text || text.trim().length === 0) {
    return []
  }
  const paragraphs = text.split(PARAGRAPH_BREAK)
  const pieces: ChunkPiece[] = []
  let parts: string[] = []
  let length = 0
  let offset = 0
  for (let i = 0; i < paragraphs.length; i++) {
    const paragraph = paragraphs[i] as string
    const separator = length > 0 ? 2 : 0
    if (length > 0 && length + separator + paragraph.length > maxChunkSize) {
      pieces.push({ text: parts.join(CHUNK_PARAGRAPH_JOINER), startOffset: offset })
      offset += length
      offset += separatorLengthAt(text, offset)
      parts = [paragraph]
      length = paragraph.length
    } else {
      length += separator + paragraph.length
      parts.push(paragraph)
    }
  }
  pieces.push({ text: parts.join(CHUNK_PARAGRAPH_JOINER), startOffset: offset })

  // A trailing empty paragraph on the size boundary would become an empty piece, which the hub rejects.
  const kept: ChunkPiece[] = []
  for (let i = 0; i < pieces.length; i++) {
    if ((pieces[i] as ChunkPiece).text.length > 0) {
      kept.push(pieces[i] as ChunkPiece)
    }
  }
  return kept
}
