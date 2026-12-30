import { describe, expect, it } from 'vitest'
import { emptyReviews, getReview, moveReview, parseReviews, putReview } from './reviewsFile'

describe('putReview', () => {
  it('replaces the saved review of a note when a new analysis saves its own', () => {
    const first = { documentId: 'doc-1', cards: [] }
    const second = { documentId: 'doc-1', cards: [{ id: 'x', category: 'estilo', type: 'comment-only' as const, context: 'c', anchor: 'a', justification: 'j', status: 'pending' as const }] }
    const file = putReview(putReview(emptyReviews(), 'Notas/Capítulo 1.md', first), 'Notas/Otra.md', first)
    const replaced = putReview(file, 'Notas/Capítulo 1.md', second)
    expect(getReview(replaced, 'Notas/Capítulo 1.md')).toEqual(second)
    expect(getReview(replaced, 'Notas/Otra.md')).toEqual(first)
  })
})

describe('moveReview', () => {
  const review = { documentId: 'doc-1', cards: [] }

  it('moves the saved review of a note to its new path and leaves every other note alone', () => {
    const file = putReview(putReview(emptyReviews(), 'Notas/Antes.md', review), 'Notas/Otra.md', { documentId: 'doc-2', cards: [] })
    const moved = moveReview(file, 'Notas/Antes.md', 'Notas/Después.md')
    expect(getReview(moved, 'Notas/Después.md')).toEqual(review)
    expect(getReview(moved, 'Notas/Antes.md')).toBeUndefined()
    expect(getReview(moved, 'Notas/Otra.md')?.documentId).toBe('doc-2')
  })

  it('changes nothing when the note had no saved review', () => {
    const file = putReview(emptyReviews(), 'Notas/Otra.md', review)
    expect(moveReview(file, 'Notas/Antes.md', 'Notas/Después.md')).toEqual(file)
  })
})


describe('stored reviews with update fields', () => {
  it('keeps initialText, origin and update across a save and load, and loads a review without them as before', () => {
    const updated = {
      documentId: 'doc-1',
      cards: [
        {
          id: 'x', category: 'estilo', type: 'track-change' as const, context: 'c', anchor: 'a', proposed: 'nuevo',
          justification: 'j', status: 'pending' as const, initialText: 'viejo', origin: 'alternative' as const,
          update: { from: 'viejo', to: 'nuevo' }
        }
      ]
    }
    const loaded = parseReviews(JSON.stringify(putReview(emptyReviews(), 'Notas/Capítulo 1.md', updated)))
    expect(getReview(loaded, 'Notas/Capítulo 1.md')).toEqual(updated)

    const old = { documentId: 'doc-1', cards: [{ id: 'y', category: 'estilo', type: 'comment-only' as const, context: 'c', anchor: 'a', justification: 'j', status: 'pending' as const }] }
    const loadedOld = parseReviews(JSON.stringify(putReview(emptyReviews(), 'Notas/Otra.md', old)))
    expect(getReview(loadedOld, 'Notas/Otra.md')).toEqual(old)
  })
})
