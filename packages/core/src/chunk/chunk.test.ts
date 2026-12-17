import { describe, expect, it } from 'vitest'
import { MAX_CHUNK_SIZE } from './chunk.constants'
import { splitIntoChunks } from './chunk'

/** A text of `n` letters. */
function letters(n: number): string {
  return new Array(n + 1).join('a')
}

/** The text of every piece. */
function textsOf(text: string, max: number): string[] {
  return splitIntoChunks(text, max).map((piece) => piece.text)
}

describe('splitIntoChunks', () => {
  it('returns no pieces for empty or whitespace-only input', () => {
    expect(splitIntoChunks('', 1000)).toEqual([])
    expect(splitIntoChunks('   \n\n  ', 1000)).toEqual([])
  })

  it('never emits an empty piece when a trailing empty paragraph lands on the size boundary', () => {
    expect(splitIntoChunks(letters(9) + '\n\n', 10)).toEqual([{ text: letters(9), startOffset: 0 }])
  })

  it('returns a single piece when the text is under the limit', () => {
    expect(splitIntoChunks('Hello world.\n\nSecond paragraph.', 1000)).toEqual([{ text: 'Hello world.\n\nSecond paragraph.', startOffset: 0 }])
  })

  it('splits at paragraph boundaries', () => {
    expect(textsOf('Paragraph one.\n\nParagraph two.\n\nParagraph three.', 29)).toEqual(['Paragraph one.', 'Paragraph two.', 'Paragraph three.'])
  })

  it('says where each piece starts in the original text', () => {
    expect(splitIntoChunks('Paragraph one.\n\nParagraph two.\n\nParagraph three.', 29).map((piece) => piece.startOffset)).toEqual([0, 16, 32])
  })

  it('rejoins paragraphs of one piece with a blank line, whatever the original line endings', () => {
    expect(textsOf('a\r\n\r\nb\n \nc', 1000)).toEqual(['a\n\nb\n\nc'])
  })

  it('sends a paragraph longer than the limit as it is', () => {
    expect(textsOf('x\n\n' + letters(20), 10)).toEqual(['x', letters(20)])
  })

  it('limits a piece to 100,000 characters by default', () => {
    expect(MAX_CHUNK_SIZE).toBe(100000)
    expect(splitIntoChunks(letters(60000) + '\n\n' + letters(60000)).length).toBe(2)
    expect(splitIntoChunks(letters(50000) + '\n\n' + letters(49998)).length).toBe(1)
  })
})
