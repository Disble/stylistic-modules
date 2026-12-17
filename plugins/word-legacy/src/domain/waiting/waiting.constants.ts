import { KNOWN_CATEGORIES } from '@stylistic/core'
import type { NodeId } from './waiting.types'

/** The journey step each hub pass belongs to. */
export const NODE_BY_PASS: { [pass: string]: NodeId } = { 'static-check': 'checks', instructions: 'instructions', correction: 'correction' }

/** The categories in the order they take the focus. */
export const FOCUS_ORDER: string[] = KNOWN_CATEGORIES.map(function (category) {
  return category.key
})

/** The display name of each known category. */
export const CATEGORY_LABELS: { [key: string]: string } = {}
KNOWN_CATEGORIES.forEach(function (category) {
  CATEGORY_LABELS[category.key] = category.label
})

/** How long a category keeps the focus. */
export const FOCUS_ROTATION_MS = 2600

/** The categories that light up, in order, while the hub writes. */
export const BEAT_SEQUENCE = [
  'ortografia', 'puntuacion', 'estilo', 'lexico', 'gramatica', 'puntuacion', 'estilo', 'tipografia', 'lexico', 'ortografia',
  'estilo', 'puntuacion', 'gramatica', 'lexico', 'estilo', 'tipografia', 'puntuacion', 'ortografia', 'estilo', 'lexico'
]

/** How long a toast stays lit after a beat. */
export const TOAST_VISIBLE_MS = 1800

/** When each beat of the sequence falls. */
export const BEAT_TIMES_MS: number[] = (function (): number[] {
  const times: number[] = []
  for (let i = 0, t = 0; i < BEAT_SEQUENCE.length; i++) {
    t += 1400 + ((i * 37) % 11) * 250
    times.push(t)
  }
  return times
})()

/** How long the whole sequence takes before it repeats. */
export const BEAT_PERIOD_MS = BEAT_TIMES_MS[BEAT_TIMES_MS.length - 1] as number

/** The accented letters and what they become. */
export const DIACRITICS: { [char: string]: string } = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u', ñ: 'n' }