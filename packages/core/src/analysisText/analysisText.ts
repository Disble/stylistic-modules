import type { SourceParagraph, AnalysisText, Span } from './analysisText.types'
import { PARAGRAPH_SEPARATOR, INDENT_MARK } from './analysisText.constants'

/**
 * The text sent to analysis: a tab before an indented, non-empty paragraph that does not already
 * start with one, paragraphs joined by a blank line.
 */
export function buildAnalysisText(source: ReadonlyArray<SourceParagraph>): AnalysisText {
  let text = ''
  const paragraphs: Span[] = []
  for (let i = 0; i < source.length; i++) {
    const paragraph = source[i] as SourceParagraph
    if (i > 0) {
      text += PARAGRAPH_SEPARATOR
    }
    if (paragraph.indented && paragraph.text.length > 0 && paragraph.text.charAt(0) !== INDENT_MARK) {
      text += INDENT_MARK
    }
    const start = text.length
    text += paragraph.text
    paragraphs.push({ start: start, end: text.length })
  }
  return { text: text, paragraphs: paragraphs }
}
