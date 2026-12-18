import { Decoration } from '@codemirror/view'
import type { Mark } from '../review/review.types'

/** The highlight of one card, with class `base`: its severity colours it, and the active one is drawn as selected text. */
export function markOf(base: string, id: string, severity: Mark['severity'], active: boolean): Decoration {
  const classes = [base, `${base}-${severity}`, ...(active ? [`${base}-active`] : [])]
  return Decoration.mark({ class: classes.join(' '), id, severity })
}
