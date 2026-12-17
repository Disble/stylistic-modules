import { describe, expect, it } from 'vitest'
import { emptyReviews, getReview, putReview } from './reviewsFile'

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
