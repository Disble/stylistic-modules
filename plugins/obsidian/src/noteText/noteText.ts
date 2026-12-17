import { addressText, buildAnalysisText } from '@stylistic/core'
import type { AddressableSuggestion } from '@stylistic/core'
import type { NoteAnalysisText, NoteOutcome, NoteParagraphs } from './noteText.types'

/** Every non-blank line of the note is one paragraph; a note has no Word indents. */
export function readNote(text: string): NoteParagraphs {
  const source: NoteParagraphs['source'] = []
  const starts: number[] = []
  let offset = 0
  for (const raw of text.split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw
    if (line.trim().length > 0) {
      source.push({ text: line, indented: false })
      starts.push(offset)
    }
    offset += raw.length + 1
  }
  return { source, starts }
}

/** The text of the note as the hub receives it. */
export function analysisTextOf(text: string): NoteAnalysisText {
  const { source, starts } = readNote(text)
  return { analysis: buildAnalysisText(source), starts }
}

/** Places each suggestion in the note with the same addressing the Word plugins use, in offsets of the note's text. */
export function locateInNote(text: string, suggestions: ReadonlyArray<AddressableSuggestion>): NoteOutcome[] {
  const { analysis, starts } = analysisTextOf(text)
  return addressText(analysis, suggestions).map((outcome): NoteOutcome => {
    if (!outcome.placed) return { placed: false, reason: outcome.reason, message: outcome.message }
    const paragraph = analysis.paragraphs[outcome.paragraph]
    const lineStart = starts[outcome.paragraph]
    if (!paragraph || lineStart === undefined) throw new Error('paragraph index out of range')
    const from = lineStart + (outcome.span.start - paragraph.start)
    return { placed: true, from, to: from + (outcome.span.end - outcome.span.start) }
  })
}
