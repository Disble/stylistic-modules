/** One document paragraph as a host read it. */
export interface SourceParagraph {
  text: string
  /** Indented and not a Title or Heading: the analysis text marks it with a tab. */
  indented: boolean
}

/** A half-open span `[start, end)` of a text. */
export interface Span {
  start: number
  end: number
}

/** The text sent to the hub and where each paragraph's own text sits in it. */
export interface AnalysisText {
  text: string
  /** One span per source paragraph, in order; it starts after any added tab. */
  paragraphs: Span[]
}
