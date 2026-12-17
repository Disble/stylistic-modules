import type { AnalysisText, Span } from '@stylistic/core'
import type { Suggestion } from '../suggestion/suggestion.types'
import type { Placement } from './address.types'

/** Matches of `needle` in `text` counted without overlap from the start, and how many start before `offset`. */
function countOccurrences(needle: string, text: string, offset: number): { before: number; total: number } {
  let before = 0
  let total = 0
  let from = 0
  let index = text.indexOf(needle, from)
  while (index >= 0) {
    if (index < offset) {
      before++
    }
    total++
    from = index + needle.length
    index = text.indexOf(needle, from)
  }
  return { before: before, total: total }
}

/** Where the span sits: its paragraph, its offset in it, and which occurrence of its text it is. */
export function placementOf(analysis: AnalysisText, suggestion: Suggestion, found: Span, paragraph: number): Placement {
  const span = analysis.paragraphs[paragraph] as Span
  const offset = found.start - span.start
  const targetText = analysis.text.slice(found.start, found.end)
  const counts = countOccurrences(targetText, analysis.text.slice(span.start, span.end), offset)
  return {
    suggestionId: suggestion.id,
    paragraph: paragraph,
    offset: offset,
    targetText: targetText,
    occurrence: counts.before,
    occurrences: counts.total,
  }
}
