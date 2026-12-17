import type { AnalysisText, SourceParagraph } from '@stylistic/core'

/** The paragraphs of a note and where each one starts in the note's text. */
export interface NoteParagraphs {
  source: SourceParagraph[]
  /** Offset in the note's text of the first character of each source paragraph. */
  starts: number[]
}

/** The note's text as it is sent to the hub, with the offsets that tie it back to the note. */
export interface NoteAnalysisText {
  analysis: AnalysisText
  starts: number[]
}

/** A suggestion placed at offsets of the note's text. */
export interface NotePlaced {
  placed: true
  from: number
  to: number
}

/** A suggestion that could not be placed, and why (the texts are the shared ones). */
export interface NoteRefused {
  placed: false
  reason: string
  message: string
}

export type NoteOutcome = NotePlaced | NoteRefused
