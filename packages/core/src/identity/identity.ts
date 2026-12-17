import { STYLISTIC_TAG_PREFIX } from './identity.constants'

/** The tag of the content control that holds a suggestion's change: `stylistic:<type>:<id>`. */
export function suggestionTag(type: 'track-change' | 'comment-only', id: string): string {
  return STYLISTIC_TAG_PREFIX + type + ':' + id
}
