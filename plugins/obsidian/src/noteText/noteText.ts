import { addressText, buildAnalysisText } from '@stylistic/core'
import type { AddressableSuggestion } from '@stylistic/core'
import { readNote } from './noteText.helpers'
import type { NoteAnalysisText, NoteOutcome } from './noteText.types'

/** The text of the note as the hub receives it. */
export function analysisTextOf(text: string): NoteAnalysisText {
  const { source, starts } = readNote(text)
  return { analysis: buildAnalysisText(source), starts }
}

/** Places each suggestion in the note with the same addressing the Word plugins use, in offsets of the note's text. */
export function locateInNote(text: string, suggestions: ReadonlyArray<AddressableSuggestion>): NoteOutcome[] {
  const { analysis, starts } = analysisTextOf(text)
  return addressText(analysis, suggestions).map((outcome): NoteOutcome => {
    if (!outcome.placed) return { placed: false, reason: outcome.reason, message: outcome.message, ...(outcome.stage ? { stage: outcome.stage } : {}) }
    const paragraph = analysis.paragraphs[outcome.paragraph]
    const lineStart = starts[outcome.paragraph]
    if (!paragraph || lineStart === undefined) throw new Error('paragraph index out of range')
    const from = lineStart + (outcome.span.start - paragraph.start)
    return { placed: true, from, to: from + (outcome.span.end - outcome.span.start) }
  })
}
