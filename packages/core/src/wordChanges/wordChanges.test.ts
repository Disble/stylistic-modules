import { describe, expect, it } from 'vitest'
import { wordChanges } from './wordChanges'

function optionOf(runs: ReturnType<typeof wordChanges>): string {
  return runs.map((run) => run.equal + run.added).join('')
}

function baseOf(runs: ReturnType<typeof wordChanges>): string {
  return runs.map((run) => run.equal + run.removed).join('')
}

describe('wordChanges', () => {
  it('leaves equal texts in one equal run', () => {
    const text = 'La tía Bunny estaba borracha.'
    expect(wordChanges(text, text)).toStrictEqual([{ equal: text, removed: '', added: '' }])
  })

  it('marks one changed word and keeps the rest equal', () => {
    expect(wordChanges('La tía Bunny estaba borracha.', 'La tía Bunny estaba cansada.')).toStrictEqual([
      { equal: 'La tía Bunny estaba', removed: '', added: '' },
      { equal: '', removed: ' borracha', added: ' cansada' },
      { equal: '.', removed: '', added: '' }
    ])
  })

  it('treats accents and case as different words', () => {
    expect(wordChanges('La tía llegó.', 'La Tía llego.')).toStrictEqual([
      { equal: 'La', removed: '', added: '' },
      { equal: '', removed: ' tía llegó', added: ' Tía llego' },
      { equal: '.', removed: '', added: '' }
    ])
  })

  it('ignores spaces when matching tokens and keeps punctuation as single signs', () => {
    const runs = wordChanges('Hola,  mundo!', 'Hola, mundo?')
    expect(runs).toStrictEqual([
      { equal: 'Hola, mundo', removed: '', added: '' },
      { equal: '', removed: '!', added: '?' }
    ])
    expect(optionOf(runs)).toBe('Hola, mundo?')
    expect(baseOf(runs).replace(/\s+/g, ' ')).toBe('Hola, mundo!')
  })

  it('joins two changes through an equal run with fewer than two words', () => {
    expect(wordChanges('A b c d', 'A x c y')).toStrictEqual([
      { equal: 'A', removed: '', added: '' },
      { equal: '', removed: ' b c d', added: ' x c y' }
    ])
    expect(wordChanges('A b c d f', 'A x c d y')).toStrictEqual([
      { equal: 'A', removed: '', added: '' },
      { equal: '', removed: ' b', added: ' x' },
      { equal: ' c d', removed: '', added: '' },
      { equal: '', removed: ' f', added: ' y' }
    ])
  })

  it('adds everything when the base is empty', () => {
    expect(wordChanges('', 'Texto nuevo.')).toStrictEqual([
      { equal: '', removed: '', added: 'Texto nuevo.' }
    ])
    expect(wordChanges('', '')).toStrictEqual([])
  })

  it('reconstructs the option exactly and the base words in order for a table of cases', () => {
    const cases: [string, string][] = [
      ['El gato duerme.', 'El gato descansa.'],
      ['Uno\ndos tres', 'Uno\ndos cuatro'],
      ['Sin espacio', 'Con espacio nuevo'],
      ['Se quita una palabra del final.', 'Se quita una palabra.'],
      ['', 'Solo añadido\ncon salto.'],
      ['Solo quitado\ncon salto.', ''],
      ['A, B; C.', 'A, X; C.'],
      ['La tía Bunny estaba borracha.', 'La tía Bunny estaba cansada.'],
      ['Primero\nsegundo\ntercero', 'Primero\ncambiado\ntercero']
    ]
    for (const entry of cases) {
      const base = entry[0]
      const option = entry[1]
      const runs = wordChanges(base, option)
      expect(optionOf(runs)).toBe(option)
      expect(baseOf(runs)).toBe(base)
    }
  })

  it('keeps the option line breaks when equal words are spaced differently', () => {
    const runs = wordChanges('Uno dos\ntres', 'Uno\ndos tres')
    expect(optionOf(runs)).toBe('Uno\ndos tres')
    expect(baseOf(runs).replace(/\s+/g, ' ')).toBe('Uno dos tres')
  })
})
