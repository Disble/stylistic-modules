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

  it('keeps the base separation when the option drops the space', () => {
    expect(wordChanges('A mi casa', 'mi casa')).toStrictEqual([
      { equal: '', removed: 'A', added: '' },
      { equal: ' mi casa', removed: '', added: '' }
    ])
    expect(wordChanges('Ya no, dijo.', 'no, dijo.')).toStrictEqual([
      { equal: '', removed: 'Ya', added: '' },
      { equal: ' no, dijo.', removed: '', added: '' }
    ])
  })

  it('treats a surrogate pair as one sign', () => {
    expect(wordChanges('Hola 😀', 'Hola 😁')).toStrictEqual([
      { equal: 'Hola', removed: '', added: '' },
      { equal: '', removed: ' 😀', added: ' 😁' }
    ])
  })

  it('reconstructs option and base after collapsing spaces and never splits a surrogate pair', () => {
    const collapse = (text: string): string => text.replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '')
    const hasLoneSurrogate = (text: string): boolean => {
      for (let index = 0; index < text.length; index += 1) {
        const code = text.charCodeAt(index)
        if (code >= 0xd800 && code <= 0xdbff) {
          const next = text.charCodeAt(index + 1)
          if (!(next >= 0xdc00 && next <= 0xdfff)) return true
          index += 1
        } else if (code >= 0xdc00 && code <= 0xdfff) {
          return true
        }
      }
      return false
    }
    const cases: [string, string][] = [
      ['El gato duerme.', 'El gato descansa.'],
      ['Uno\ndos tres', 'Uno\ndos cuatro'],
      ['Sin espacio', 'Con espacio nuevo'],
      ['Se quita una palabra del final.', 'Se quita una palabra.'],
      ['', 'Solo añadido\ncon salto.'],
      ['Solo quitado\ncon salto.', ''],
      ['A, B; C.', 'A, X; C.'],
      ['La tía Bunny estaba borracha.', 'La tía Bunny estaba cansada.'],
      ['Primero\nsegundo\ntercero', 'Primero\ncambiado\ntercero'],
      ['Hola,  mundo!', 'Hola, mundo?'],
      ['Uno dos\ntres', 'Uno\ndos tres'],
      ['A mi casa', 'mi casa'],
      ['Ya no, dijo.', 'no, dijo.'],
      ['Hola 😀', 'Hola 😁']
    ]
    for (const entry of cases) {
      const base = entry[0]
      const option = entry[1]
      const runs = wordChanges(base, option)
      expect(collapse(optionOf(runs))).toBe(collapse(option))
      expect(collapse(baseOf(runs))).toBe(collapse(base))
      for (const run of runs) {
        expect(hasLoneSurrogate(run.equal)).toBe(false)
        expect(hasLoneSurrogate(run.removed)).toBe(false)
        expect(hasLoneSurrogate(run.added)).toBe(false)
      }
    }
  })
})
