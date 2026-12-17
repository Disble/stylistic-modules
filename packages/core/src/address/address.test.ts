import { describe, expect, it } from 'vitest'
import { addressText } from './address'
import { buildAnalysisText } from '../analysisText/analysisText'
import { locateText } from './address.helpers'
import type { AddressableSuggestion, AddressOutcome } from './address.types'

/** Builds a suggestion for the tests. */
function suggestion(overrides: Partial<AddressableSuggestion>): AddressableSuggestion {
  return { context: '', anchor: '', suggestedText: '', type: 'track-change', ...overrides }
}

/** Addresses the suggestions on paragraphs of plain text. */
function addressOn(texts: string[], suggestions: AddressableSuggestion[]): AddressOutcome[] {
  return addressText(buildAnalysisText(texts.map((text) => ({ text: text, indented: false }))), suggestions)
}

/** The refusal a suggestion that crosses paragraphs gets. */
const PARAGRAPH_REFUSAL = { placed: false, reason: 'unsupported-paragraph-edit', message: 'Los cambios entre párrafos aún no se pueden aplicar.' }

describe('addressText', () => {
  it('rule 1: refuses an empty anchor as a command error', () => {
    expect(addressOn(['Hola mundo'], [suggestion({ context: 'Hola mundo', anchor: '' })])).toEqual([
      { placed: false, reason: 'command-error', message: 'Insert-only suggestions require anchor text' }
    ])
  })

  it('rule 2: refuses a track change whose replacement holds a line break', () => {
    expect(addressOn(['Hola mundo'], [suggestion({ context: 'Hola mundo', anchor: 'mundo', suggestedText: 'a\nb' })])).toEqual([PARAGRAPH_REFUSAL])
  })

  it('rule 2: does not apply to comment-only suggestions', () => {
    expect(addressOn(['Hola mundo'], [suggestion({ context: 'Hola mundo', anchor: 'mundo', suggestedText: 'a\nb', type: 'comment-only' })])).toEqual([
      { placed: true, span: { start: 5, end: 10 }, paragraph: 0 }
    ])
  })

  it('rule 2: a track change without replacement text is not a paragraph edit', () => {
    const outcomes = addressOn(['Hola mundo'], [suggestion({ context: 'Hola mundo', anchor: 'mundo', suggestedText: undefined })])
    expect(outcomes.map((o) => o.placed)).toEqual([true])
  })

  it('rule 3: places a context found exactly, in its paragraph', () => {
    const outcomes = addressOn(['Primero', 'Segundo párrafo aquí'], [suggestion({ context: 'Segundo párrafo aquí', anchor: 'párrafo' })])
    expect(outcomes).toEqual([{ placed: true, span: { start: 17, end: 24 }, paragraph: 1 }])
  })

  it('rule 3: places a context found only ignoring whitespace, on the text the document holds', () => {
    const outcomes = addressOn(['Hola mundo cruel'], [suggestion({ context: 'Hola  mundo cruel', anchor: 'mundo cruel' })])
    expect(outcomes).toEqual([{ placed: true, span: { start: 5, end: 16 }, paragraph: 0 }])
  })

  it('rule 3: a context that is nowhere is not-found at the context stage', () => {
    expect(addressOn(['Hola mundo'], [suggestion({ context: 'No existe', anchor: 'existe' })])).toEqual([
      { placed: false, reason: 'not-found', message: 'Anchor no encontrado en el contexto', stage: 'context' }
    ])
  })

  it('rule 3: an empty context is not-found at the context stage', () => {
    expect(addressOn(['Hola mundo'], [suggestion({ context: '', anchor: 'mundo' })])).toEqual([
      { placed: false, reason: 'not-found', message: 'Anchor no encontrado en el contexto', stage: 'context' }
    ])
  })

  it('rule 3: a context found twice is ambiguous, never resolved to the first', () => {
    expect(addressOn(['mismo texto', 'mismo texto'], [suggestion({ context: 'mismo texto', anchor: 'texto' })])).toEqual([
      { placed: false, reason: 'ambiguous', message: 'El texto aparece varias veces en el párrafo.' }
    ])
  })

  it('rule 3: an exact hit wins over a whitespace-insensitive search', () => {
    const outcomes = addressOn(['a b', 'ab'], [suggestion({ context: 'a b', anchor: 'a b' })])
    expect(outcomes.map((o) => (o.placed ? o.paragraph : -1))).toEqual([0])
  })

  it('rule 4: an anchor missing from its context is not-found at the anchor stage', () => {
    expect(addressOn(['Hola mundo'], [suggestion({ context: 'Hola mundo', anchor: 'luna' })])).toEqual([
      { placed: false, reason: 'not-found', message: 'Anchor no encontrado en el contexto', stage: 'anchor' }
    ])
  })

  it('rule 4: an anchor found twice in its context is ambiguous', () => {
    expect(addressOn(['la casa y la mesa'], [suggestion({ context: 'la casa y la mesa', anchor: 'la' })])).toEqual([
      { placed: false, reason: 'ambiguous', message: 'El texto aparece varias veces en el párrafo.' }
    ])
  })

  it('rule 5: an anchor across two paragraphs is an unsupported paragraph edit', () => {
    expect(addressOn(['uno', 'dos'], [suggestion({ context: 'uno\n\ndos', anchor: 'uno\n\ndos', suggestedText: 'x' })])).toEqual([PARAGRAPH_REFUSAL])
  })

  it('rule 5: an anchor on the tab added for indentation is an unsupported paragraph edit', () => {
    const analysis = buildAnalysisText([{ text: 'Hola', indented: true }])
    expect(addressText(analysis, [suggestion({ context: '\tHola', anchor: '\t' })])).toEqual([PARAGRAPH_REFUSAL])
  })

  it("rule 5: an anchor after the added tab is placed relative to the paragraph's own text", () => {
    const analysis = buildAnalysisText([{ text: 'Hola mundo', indented: true }])
    const outcomes = addressText(analysis, [suggestion({ context: '\tHola mundo', anchor: 'mundo' })])
    expect(outcomes).toEqual([{ placed: true, span: { start: 6, end: 11 }, paragraph: 0 }])
    expect(analysis.paragraphs[0]).toEqual({ start: 1, end: 11 })
  })

  it('rule 6: a second suggestion on the same span is a conflict', () => {
    const outcomes = addressOn(
      ['Hola mundo'],
      [suggestion({ context: 'Hola mundo', anchor: 'mundo' }), suggestion({ context: 'Hola mundo', anchor: 'mundo', suggestedText: 'luna' })]
    )
    expect(outcomes).toEqual([
      { placed: true, span: { start: 5, end: 10 }, paragraph: 0 },
      { placed: false, reason: 'conflict', message: 'En conflicto con otra sugerencia del mismo texto.' }
    ])
  })

  it('rule 6: two suggestions that do not overlap are both placed', () => {
    const outcomes = addressOn(
      ['Hola mundo cruel'],
      [suggestion({ context: 'Hola mundo cruel', anchor: 'Hola' }), suggestion({ context: 'Hola mundo cruel', anchor: 'cruel' })]
    )
    expect(outcomes.map((o) => (o.placed ? [o.span.start, o.span.end] : null))).toEqual([
      [0, 4],
      [11, 16]
    ])
  })

  it('rule 6: a refused suggestion never blocks a later one', () => {
    const outcomes = addressOn(
      ['Hola mundo'],
      [suggestion({ context: 'Hola mundo', anchor: 'mundo', suggestedText: 'a\nb' }), suggestion({ context: 'Hola mundo', anchor: 'mundo', suggestedText: 'luna' })]
    )
    expect(outcomes.map((o) => o.placed)).toEqual([false, true])
  })

  it('answers every suggestion, in order, and none for no suggestions', () => {
    expect(addressOn(['Hola'], [])).toEqual([])
  })
})

describe('locateText', () => {
  it('finds every exact match, overlapping ones included', () => {
    expect(locateText('aa', 'aaa')).toEqual([
      { start: 0, end: 2 },
      { start: 1, end: 3 }
    ])
  })

  it('falls back to a search that ignores whitespace and returns the haystack span', () => {
    expect(locateText('a  b', 'x a b y')).toEqual([{ start: 2, end: 5 }])
  })

  it('finds nothing for an empty needle', () => {
    expect(locateText('', 'abc')).toEqual([])
  })
})
