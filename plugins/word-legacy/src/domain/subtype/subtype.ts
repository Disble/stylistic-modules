import { markdownFormatting } from '@stylistic/core'
import type { Suggestion } from '../suggestion/suggestion.types'
import type { Subtype } from './subtype.types'

/**
 * How a suggestion is applied. The backend encodes typography as markdown in `suggestedText`
 * (`**anchor**`, `*anchor*`; the rule is the shared one); anything else is a literal replacement,
 * and an empty one deletes.
 */
export function resolveSubtype(suggestion: Suggestion): Subtype {
  if (suggestion.type === 'comment-only') {
    return { kind: 'comment' }
  }
  const text = suggestion.suggestedText === undefined ? '' : suggestion.suggestedText
  const formatting = markdownFormatting(text, suggestion.anchor)
  if (formatting) {
    return { kind: formatting }
  }
  return { kind: 'replace', text: text }
}
