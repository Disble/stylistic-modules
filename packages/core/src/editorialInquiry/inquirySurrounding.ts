import type { EditorialInquiry, InquiryCard, InquiryDocument, InquiryDocumentPlace } from './editorialInquiry.types'

/** Hub server validation only; this client uses the per-side ceiling below. */
export const INQUIRY_SURROUNDING_MAX_LENGTH = 16000

/**
 * Most characters gathered from whole blocks beyond the current paragraph on one side.
 * The user chose this range as the most to include.
 */
const INQUIRY_NEIGHBOUR_MAX_CHARACTERS = 500

/**
 * Minimum already gathered before leaving out the next block that would exceed the maximum.
 * More than a chapter title plus a part title or two one-line replies, less than a usual narrative paragraph.
 */
const INQUIRY_NEIGHBOUR_MIN_CHARACTERS = 150

/**
 * Hard ceiling per side, including the current paragraph's part on that side, counted as plain characters.
 * Worst case about 4,000 characters in all, repeated in every model round.
 */
const INQUIRY_SIDE_MAX_CHARACTERS = 2000

/** Where a located suggestion starts and ends, possibly across more than one block. */
interface LocatedSpan {
  startBlock: number
  startFrom: number
  endBlock: number
  endTo: number
}

/** One block of the document and where its text starts in the document text. */
interface Block {
  start: number
  text: string
}

/** The document text as it is and its blocks in order. */
interface BlockDocument {
  text: string
  blocks: Block[]
}

/** Splits a note's text into line blocks without rebuilding the text between them. */
function splitTextBlocks(text: string): BlockDocument {
  const blocks: Block[] = []
  const lines = text.split('\n')
  let offset = 0
  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index] as string
    const line = raw.charAt(raw.length - 1) === '\r' ? raw.slice(0, -1) : raw
    blocks.push({ start: offset, text: line })
    offset += raw.length + 1
  }
  return { text: text, blocks: blocks }
}

/** Joins host paragraphs as blocks of one document text, keeping every entry in order. */
function paragraphBlocks(paragraphs: readonly string[]): BlockDocument {
  const blocks: Block[] = []
  let offset = 0
  for (let index = 0; index < paragraphs.length; index++) {
    const text = paragraphs[index] as string
    blocks.push({ start: offset, text: text })
    offset += text.length + (index < paragraphs.length - 1 ? 2 : 0)
  }
  return { text: paragraphs.join('\n\n'), blocks: blocks }
}

function isBlankSpace(char: string): boolean {
  return /\s/.test(char)
}

/** Whether a character ends a sentence for the far-end cut. */
function isSentenceEnd(char: string): boolean {
  return char === '.' || char === '!' || char === '?' || char === '…'
}

/** First index at or after `start` that is not blank space. */
function skipBlankSpaces(text: string, start: number): number {
  let index = start
  while (index < text.length && isBlankSpace(text.charAt(index))) index++
  return index
}

/** Whether a code unit is the high half of a surrogate pair. */
function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff
}

/** Whether a code unit is the low half of a surrogate pair. */
function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff
}

/** Moves an end index back so it never separates a surrogate pair or a CRLF. */
function safeCutEnd(text: string, end: number): number {
  let cut = Math.max(0, Math.min(text.length, end))
  while (cut > 0 && cut < text.length) {
    const before = text.charCodeAt(cut - 1)
    const at = text.charCodeAt(cut)
    if (isHighSurrogate(before) && isLowSurrogate(at)) {
      cut--
      continue
    }
    if (before === 13 && at === 10) {
      cut--
      continue
    }
    break
  }
  return cut
}

/** Moves a start index forward so it never separates a surrogate pair or a CRLF. */
function safeCutStart(text: string, start: number): number {
  let cut = Math.max(0, Math.min(text.length, start))
  while (cut > 0 && cut < text.length) {
    const before = text.charCodeAt(cut - 1)
    const at = text.charCodeAt(cut)
    if (isHighSurrogate(before) && isLowSurrogate(at)) {
      cut++
      continue
    }
    if (before === 13 && at === 10) {
      cut++
      continue
    }
    break
  }
  return cut
}

/** Keeps the prefix of a neighbour that fits, cutting its far end at a sentence end or blank space. */
function fitPrefix(text: string, budget: number): string {
  if (text.length <= budget) return text
  const end = safeCutEnd(text, Math.min(text.length, budget))
  for (let index = end - 1; index >= 0; index--) {
    if (isSentenceEnd(text.charAt(index))) return text.slice(0, index + 1)
  }
  for (let index = end - 1; index >= 0; index--) {
    if (isBlankSpace(text.charAt(index))) {
      let cut = index
      while (cut > 0 && isBlankSpace(text.charAt(cut - 1))) cut--
      if (cut > 0) return text.slice(0, cut)
      break
    }
  }
  return text.slice(0, end)
}

/** Keeps the suffix of a neighbour that fits, cutting its far end at a sentence end or blank space. */
function fitSuffix(text: string, budget: number): string {
  if (text.length <= budget) return text
  const start = safeCutStart(text, text.length - budget)
  if (start <= 0) return text
  if (start >= text.length) return ''
  let previous = start - 1
  while (previous >= 0 && isBlankSpace(text.charAt(previous))) previous--
  if (previous >= 0 && isSentenceEnd(text.charAt(previous))) {
    return text.slice(skipBlankSpaces(text, start))
  }
  for (let index = start; index < text.length; index++) {
    if (isSentenceEnd(text.charAt(index))) return text.slice(skipBlankSpaces(text, index + 1))
  }
  for (let index = start; index < text.length; index++) {
    if (isBlankSpace(text.charAt(index))) {
      const next = skipBlankSpaces(text, index)
      if (next < text.length) return text.slice(next)
      break
    }
  }
  return text.slice(start)
}

/** Applies the same per-side ceiling and safe cut to surrounding text that was not placed in a document. */
export function fitInquirySurrounding(surrounding: EditorialInquiry['surrounding']): EditorialInquiry['surrounding'] {
  return {
    before: fitSuffix(surrounding.before, INQUIRY_SIDE_MAX_CHARACTERS),
    after: fitPrefix(surrounding.after, INQUIRY_SIDE_MAX_CHARACTERS)
  }
}

/** Finds the start and end blocks and offsets of a range the host already knows in the document. */
function placeFromRange(document: BlockDocument, from: number, to: number): LocatedSpan | undefined {
  if (!isOffset(from) || !isOffset(to) || to < from) return undefined
  let startBlock = -1
  let startFrom = 0
  for (let index = 0; index < document.blocks.length; index++) {
    const block = document.blocks[index] as Block
    if (from < block.start || from > block.start + block.text.length) continue
    startBlock = index
    startFrom = from - block.start
    break
  }
  if (startBlock < 0) return undefined
  const firstBlock = document.blocks[startBlock] as Block
  let endBlock = startBlock
  let endTo = Math.min(to - firstBlock.start, firstBlock.text.length)
  for (let index = startBlock + 1; index < document.blocks.length; index++) {
    const block = document.blocks[index] as Block
    if (to <= block.start) break
    endBlock = index
    endTo = Math.min(to - block.start, block.text.length)
  }
  if (endBlock === startBlock && endTo < startFrom) return undefined
  return { startBlock: startBlock, startFrom: startFrom, endBlock: endBlock, endTo: endTo }
}

function isOffset(value: number): boolean {
  return typeof value === 'number' && value >= 0 && Math.floor(value) === value
}

/** Counts every occurrence of `needle` in `text`, starting at `start`. */
function countOccurrences(text: string, needle: string, start: number): number {
  if (needle.length === 0) return 0
  let count = 0
  let position = text.indexOf(needle, start)
  while (position >= 0) {
    count++
    position = text.indexOf(needle, position + 1)
  }
  return count
}

/** Places the card by unique context and unique anchor when the host supplied no place. */
function placeFromText(document: BlockDocument, context: string, anchor: string): LocatedSpan | undefined {
  if (!context || !anchor) return undefined
  let foundBlock = -1
  let foundStart = -1
  let matches = 0
  for (let index = 0; index < document.blocks.length; index++) {
    const block = document.blocks[index] as Block
    let position = block.text.indexOf(context)
    while (position >= 0) {
      matches++
      if (matches > 1) return undefined
      foundBlock = index
      foundStart = position
      position = block.text.indexOf(context, position + 1)
    }
  }
  if (matches !== 1 || foundBlock < 0) return undefined
  if (countOccurrences(context, anchor, 0) !== 1) return undefined
  const inContext = context.indexOf(anchor)
  const end = foundStart + inContext + anchor.length
  return { startBlock: foundBlock, startFrom: foundStart + inContext, endBlock: foundBlock, endTo: end }
}

/** Finds the first block before the span that the 500 and 150 rules select. */
function firstSelectedBlock(document: BlockDocument, span: LocatedSpan): number {
  let first = span.startBlock
  let gathered = 0
  for (let index = span.startBlock - 1; index >= 0; index--) {
    const length = (document.blocks[index] as Block).text.length
    if (gathered + length <= INQUIRY_NEIGHBOUR_MAX_CHARACTERS) {
      first = index
      gathered += length
      continue
    }
    if (gathered >= INQUIRY_NEIGHBOUR_MIN_CHARACTERS) break
    first = index
    gathered += length
    break
  }
  return first
}

/** Finds the last block after the span that the 500 and 150 rules select. */
function lastSelectedBlock(document: BlockDocument, span: LocatedSpan): number {
  let last = span.endBlock
  let gathered = 0
  for (let index = span.endBlock + 1; index < document.blocks.length; index++) {
    const length = (document.blocks[index] as Block).text.length
    if (gathered + length <= INQUIRY_NEIGHBOUR_MAX_CHARACTERS) {
      last = index
      gathered += length
      continue
    }
    if (gathered >= INQUIRY_NEIGHBOUR_MIN_CHARACTERS) break
    last = index
    gathered += length
    break
  }
  return last
}

/** Builds both sides from the document text and a located span, taking whole blocks outwards. */
function buildSurrounding(document: BlockDocument, span: LocatedSpan): EditorialInquiry['surrounding'] | undefined {
  const firstBlock = document.blocks[span.startBlock]
  const lastBlock = document.blocks[span.endBlock]
  if (firstBlock === undefined || lastBlock === undefined) return undefined
  const from = Math.max(0, Math.min(span.startFrom, firstBlock.text.length))
  const to = Math.max(0, Math.min(span.endTo, lastBlock.text.length))

  const beforeAnchor = firstBlock.start + from
  const beforeCurrent = document.text.slice(firstBlock.start, beforeAnchor)
  const containsBefore = beforeCurrent.length < INQUIRY_SIDE_MAX_CHARACTERS
  const first = containsBefore ? firstSelectedBlock(document, span) : span.startBlock
  const beforeNeighbours = document.text.slice((document.blocks[first] as Block).start, firstBlock.start)
  let before: string
  if (!containsBefore) {
    before = fitSuffix(beforeCurrent, INQUIRY_SIDE_MAX_CHARACTERS)
  } else if (beforeCurrent.length + beforeNeighbours.length <= INQUIRY_SIDE_MAX_CHARACTERS) {
    before = beforeNeighbours + beforeCurrent
  } else {
    const budget = INQUIRY_SIDE_MAX_CHARACTERS - beforeCurrent.length
    before = fitSuffix(beforeNeighbours, budget) + beforeCurrent
  }

  const currentEnd = lastBlock.start + lastBlock.text.length
  const afterAnchor = lastBlock.start + to
  const afterCurrent = document.text.slice(afterAnchor, currentEnd)
  const containsAfter = afterCurrent.length < INQUIRY_SIDE_MAX_CHARACTERS
  const last = containsAfter ? lastSelectedBlock(document, span) : span.endBlock
  const lastIncluded = document.blocks[last] as Block
  const afterNeighbours = document.text.slice(currentEnd, lastIncluded.start + lastIncluded.text.length)
  let after: string
  if (!containsAfter) {
    after = fitPrefix(afterCurrent, INQUIRY_SIDE_MAX_CHARACTERS)
  } else if (afterCurrent.length + afterNeighbours.length <= INQUIRY_SIDE_MAX_CHARACTERS) {
    after = afterCurrent + afterNeighbours
  } else {
    const budget = INQUIRY_SIDE_MAX_CHARACTERS - afterCurrent.length
    after = afterCurrent + fitPrefix(afterNeighbours, budget)
  }
  return { before: before, after: after }
}

/**
 * The neighbouring document text around a card, from text or paragraphs a host read.
 * Uses the place the host already knows first; otherwise accepts only one context and anchor match.
 * Returns undefined when the suggestion cannot be placed, so the caller can use its existing excerpt.
 */
export function inquirySurrounding(
  document: InquiryDocument,
  card: Pick<InquiryCard, 'context' | 'anchor'>
): EditorialInquiry['surrounding'] | undefined {
  if ('text' in document) {
    const blocks = splitTextBlocks(document.text)
    let span: LocatedSpan | undefined
    if (document.range) span = placeFromRange(blocks, document.range.from, document.range.to)
    if (!span) span = placeFromText(blocks, card.context, card.anchor)
    return span ? buildSurrounding(blocks, span) : undefined
  }
  const blocks = paragraphBlocks(document.paragraphs)
  let span: LocatedSpan | undefined
  if (document.place) {
    const place: InquiryDocumentPlace = document.place
    const block = blocks.blocks[place.paragraph]
    if (
      block !== undefined &&
      isOffset(place.paragraph) &&
      isOffset(place.from) &&
      isOffset(place.to) &&
      place.from <= block.text.length &&
      place.to >= place.from
    ) {
      span = {
        startBlock: place.paragraph,
        startFrom: place.from,
        endBlock: place.paragraph,
        endTo: Math.min(place.to, block.text.length)
      }
    }
  }
  if (!span) span = placeFromText(blocks, card.context, card.anchor)
  return span ? buildSurrounding(blocks, span) : undefined
}
