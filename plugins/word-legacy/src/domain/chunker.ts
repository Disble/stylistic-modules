import { splitIntoChunks } from '@stylistic/core'
import type { Chunk } from './chunker.types'

/** Splits the analysis text at paragraph boundaries (the rule is the shared one) and numbers the chunks by index. */
export function splitText(text: string, maxChunkSize?: number): Chunk[] {
  return splitIntoChunks(text, maxChunkSize).map(function (piece, index) {
    return { id: String(index), text: piece.text }
  })
}
