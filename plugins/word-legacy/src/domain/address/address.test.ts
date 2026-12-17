import { describe, expect, it } from 'vitest'
import { buildAnalysisText } from '@stylistic/core'
import { addressSuggestions } from './address'
import type { Suggestion } from '../suggestion/suggestion.types'

/** Builds a suggestion for the tests. */
function suggestion(overrides: Partial<Suggestion> & { id: string }): Suggestion {
  return { context: '', anchor: '', suggestedText: '', justification: 'why', category: 'Estilo', severity: 'low', type: 'track-change', ...overrides }
}

/** Builds the analysis text of the given paragraphs. */
function analysisOf(...texts: string[]) {
  return buildAnalysisText(texts.map((text) => ({ text: text, indented: false })))
}

describe('addressSuggestions', () => {
  it('places a suggestion at its paragraph, offset and the document text, counting its occurrence', () => {
    const result = addressSuggestions(analysisOf('Primero', 'Segundo párrafo aquí'), [
      suggestion({ id: 's1', context: 'Segundo párrafo aquí', anchor: 'párrafo' }),
    ])
    expect(result.failures).toEqual([])
    expect(result.placed).toEqual([{ suggestionId: 's1', paragraph: 1, offset: 8, targetText: 'párrafo', occurrence: 0, occurrences: 1 }])
  })

  it("places an anchor after the added tab relative to the paragraph's own text", () => {
    const analysis = buildAnalysisText([{ text: 'Hola mundo', indented: true }])
    const result = addressSuggestions(analysis, [suggestion({ id: 's1', context: '\tHola mundo', anchor: 'mundo' })])
    expect(result.failures).toEqual([])
    expect(result.placed).toEqual([{ suggestionId: 's1', paragraph: 0, offset: 5, targetText: 'mundo', occurrence: 0, occurrences: 1 }])
  })

  it('reports a refusal with the suggestion id, the reason, the message and the stage', () => {
    const result = addressSuggestions(analysisOf('Hola mundo'), [suggestion({ id: 's1', context: 'Hola mundo', anchor: 'luna' })])
    expect(result.placed).toEqual([])
    expect(result.failures).toEqual([{ suggestionId: 's1', reason: 'not-found', message: 'Anchor no encontrado en el contexto', stage: 'anchor' }])
  })

  it('reports a refusal that has no stage without one', () => {
    const result = addressSuggestions(analysisOf('Hola mundo'), [
      suggestion({ id: 's1', context: 'Hola mundo', anchor: 'mundo' }),
      suggestion({ id: 's2', context: 'Hola mundo', anchor: 'mundo', suggestedText: 'luna' }),
    ])
    expect(result.placed.map((p) => p.suggestionId)).toEqual(['s1'])
    expect(result.failures).toEqual([{ suggestionId: 's2', reason: 'conflict', message: 'En conflicto con otra sugerencia del mismo texto.' }])
  })

  it('counts the occurrence of the target in its paragraph and the paragraph total', () => {
    const analysis = analysisOf('Un gato y otro gato y un gato', 'gato')
    const result = addressSuggestions(analysis, [
      suggestion({ id: 's1', context: 'otro gato y', anchor: 'gato' }),
      suggestion({ id: 's2', context: 'y un gato', anchor: 'gato' }),
    ])
    expect(result.failures).toEqual([])
    expect(result.placed.map((p) => [p.paragraph, p.offset, p.occurrence, p.occurrences])).toEqual([
      [0, 15, 1, 3],
      [0, 25, 2, 3],
    ])
  })

  it('counts occurrences without overlap', () => {
    const result = addressSuggestions(analysisOf('aaaa b aa'), [suggestion({ id: 's1', context: 'b aa', anchor: 'aa' })])
    expect(result.placed.map((p) => [p.offset, p.occurrence, p.occurrences])).toEqual([[7, 2, 3]])
  })
})
