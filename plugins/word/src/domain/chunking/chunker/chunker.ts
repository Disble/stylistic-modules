/* global console */

/**
 * Text chunking module — splits document text into sized chunks at paragraph
 * boundaries for sequential delivery to the Mastra editorial workflow.
 *
 * The split rule is shared with the legacy add-in (`@stylistic/core`): never
 * splits mid-paragraph, paragraphs exceeding `maxChunkSize` are sent as-is and
 * small documents produce a single chunk. This module adds the positional
 * metadata (`index`, `total`) the pipeline carries.
 *
 * @module chunker
 */

import { splitIntoChunks } from "@stylistic/core";
import type { TextChunk } from "../TextChunk.types";

/**
 * Splits a document's full text into chunks that respect paragraph boundaries.
 *
 * @param text         - The full document text.
 * @param maxChunkSize - Maximum characters per chunk. Callers supply it from configuration.
 * @returns An array of {@link TextChunk} objects with positional metadata.
 *          Returns an empty array if `text` is empty or whitespace-only.
 */
export function splitText(text: string, maxChunkSize: number): TextChunk[] {
  console.log(`✂️ [Chunker] splitText: ${text.length} chars, maxChunkSize: ${maxChunkSize}`);
  const pieces = splitIntoChunks(text, maxChunkSize);
  const chunks = pieces.map((piece, index) => ({
    text: piece.text,
    index,
    total: pieces.length,
    startOffset: piece.startOffset,
  }));

  console.log(`✂️ [Chunker] ${chunks.length} chunk(s) generados`);
  return chunks;
}
