import { describe, expect, it } from 'vitest'
import { markdownFormatting } from './formatting'

describe('markdownFormatting', () => {
  it('reads markdown bold over the exact anchor as bold', () => {
    expect(markdownFormatting('**clave**', 'clave')).toBe('bold')
  })

  it('reads markdown italics over the exact anchor as italic', () => {
    expect(markdownFormatting('*clave*', 'clave')).toBe('italic')
  })

  it('reads a plain text, an empty text and a deletion as no formatting', () => {
    expect(markdownFormatting('b', 'a')).toBeNull()
    expect(markdownFormatting('', 'sobra')).toBeNull()
  })

  it('does not format when the markdown text differs from the anchor', () => {
    expect(markdownFormatting('**otra**', 'clave')).toBeNull()
    expect(markdownFormatting('*otra*', 'clave')).toBeNull()
  })

  it('does not format an empty markdown pair', () => {
    expect(markdownFormatting('****', '')).toBeNull()
    expect(markdownFormatting('**', '')).toBeNull()
  })

  it('does not read a mixed star pair as italics', () => {
    expect(markdownFormatting('*a**', 'a')).toBeNull()
    expect(markdownFormatting('**a*', 'a')).toBeNull()
  })
})
