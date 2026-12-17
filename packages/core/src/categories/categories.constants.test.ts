import { describe, expect, it } from 'vitest'
import { KNOWN_CATEGORIES } from './categories.constants'

describe('KNOWN_CATEGORIES', () => {
  it('lists the six categories in tally order with their labels', () => {
    expect(KNOWN_CATEGORIES.map((c) => [c.key, c.label])).toEqual([
      ['estilo', 'Estilo'],
      ['puntuacion', 'Puntuación'],
      ['lexico', 'Léxico'],
      ['gramatica', 'Gramática'],
      ['tipografia', 'Tipografía'],
      ['ortografia', 'Ortografía']
    ])
  })
})
