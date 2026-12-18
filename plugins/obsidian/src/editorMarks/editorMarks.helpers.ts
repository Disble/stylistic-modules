import { Decoration } from '@codemirror/view'

/** The highlight of one card, with class `base`: every card looks the same, and the active one is drawn stronger. */
export function markOf(base: string, id: string, active: boolean): Decoration {
  return Decoration.mark({ class: active ? `${base} ${base}-active` : base, id })
}
