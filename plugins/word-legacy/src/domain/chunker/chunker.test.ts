import { describe, expect, it } from 'vitest'
import { MAX_CHUNK_SIZE } from '@stylistic/core'
import { splitText } from './chunker'

/** A text of `n` letters. */
function letters(n: number): string {
  return new Array(n + 1).join('a')
}

describe('splitText', () => {
  it('returns no chunks for blank input', () => {
    expect(splitText('', 1000)).toEqual([])
  })

  it('returns a single chunk with id 0 when the text is under the limit', () => {
    expect(splitText('Hello world.\n\nSecond paragraph.', 1000)).toEqual([{ id: '0', text: 'Hello world.\n\nSecond paragraph.' }])
  })

  it('numbers the chunks by index as strings', () => {
    const chunks = splitText('Paragraph one.\n\nParagraph two.\n\nParagraph three.', 29)
    expect(chunks).toEqual([
      { id: '0', text: 'Paragraph one.' },
      { id: '1', text: 'Paragraph two.' },
      { id: '2', text: 'Paragraph three.' },
    ])
  })

  it('numbers the chunks again after an empty trailing one is dropped', () => {
    expect(splitText('x\n\n' + letters(20) + '\n\n', 10)).toEqual([
      { id: '0', text: 'x' },
      { id: '1', text: letters(20) },
    ])
  })

  it('limits a chunk to the shared 100,000 characters by default', () => {
    expect(MAX_CHUNK_SIZE).toBe(100000)
    const chunks = splitText(letters(60000) + '\n\n' + letters(60000))
    expect(chunks.map((c) => c.id)).toEqual(['0', '1'])
  })
})
