import type { InquiryActivity, InquiryAnswerPart, InquirySource } from './inquirySession.types'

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

/** What each hub tool did: done, attempted, and where. Unknown tools of a newer hub use the last entry. */
const TOOLS: { [tool: string]: [string, string, string] } = {
  search_rae: ['Buscó', 'buscar', 'en la RAE'],
  read_rae_entry: ['Leyó', 'leer', 'en el Diccionario panhispánico de dudas'],
  search_web: ['Buscó', 'buscar', 'en la web'],
  other: ['Consultó', 'consultar', 'en otra fuente']
}

/** One line that tells the author what the investigator consulted, the same in every panel. */
export function inquiryActivityLabel(activity: InquiryActivity): string {
  const known = Object.prototype.hasOwnProperty.call(TOOLS, activity.tool)
  const words = TOOLS[known ? activity.tool : 'other'] as [string, string, string]
  const failed = activity.outcome === 'error'
  return (failed ? 'No se pudo completar: ' + words[1] : words[0]) + ' «' + activity.query + '» ' + words[2]
}
