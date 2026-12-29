import type { InquiryAnswerPart, InquirySource } from './inquirySession.types'

/**
 * Splits an answer into text and `[n]` citations. Only a number that exists in the turn's sources becomes a
 * citation; any other bracket stays part of the plain text.
 */
export function splitCitations(answer: string, sources: readonly InquirySource[]): InquiryAnswerPart[] {
  const parts: InquiryAnswerPart[] = []
  const pattern = /\[(\d+)\]/g
  let start = 0
  let match = pattern.exec(answer)
  while (match !== null) {
    const number = Number(match[1])
    let source: InquirySource | undefined
    for (let index = 0; index < sources.length; index++) {
      const candidate = sources[index]
      if (candidate && candidate.number === number) {
        source = candidate
        break
      }
    }
    if (source) {
      if (match.index > start) parts.push({ type: 'text', text: answer.slice(start, match.index) })
      parts.push({ type: 'citation', number: number, source: source })
      start = match.index + match[0].length
    }
    match = pattern.exec(answer)
  }
  if (start < answer.length) parts.push({ type: 'text', text: answer.slice(start) })
  return parts
}
