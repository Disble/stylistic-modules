import { describe, expect, it } from 'vitest'
import { wordChangeSegments } from '../index'

describe('wordChangeSegments', () => {
  it('keeps equal texts as one equal segment', () => {
    const text = 'La tía estaba borracha.'
    expect(wordChangeSegments(text, text)).toStrictEqual([{ kind: 'equal', text: text }])
  })

  it('separates a change at the start with a space outside removed and added', () => {
    expect(wordChangeSegments('El gato duerme.', 'La gato duerme.')).toStrictEqual([
      { kind: 'removed', text: 'El' },
      { kind: 'equal', text: ' ' },
      { kind: 'added', text: 'La' },
      { kind: 'equal', text: ' gato duerme.' }
    ])
  })

  it('moves the spaces around a change in the middle outside removed and added', () => {
    expect(wordChangeSegments('La tía estaba borracha.', 'La tía estaba cansada.')).toStrictEqual([
      { kind: 'equal', text: 'La tía estaba ' },
      { kind: 'removed', text: 'borracha' },
      { kind: 'equal', text: ' ' },
      { kind: 'added', text: 'cansada' },
      { kind: 'equal', text: '.' }
    ])
  })

  it('separates a change at the end with a space outside removed and added', () => {
    expect(wordChangeSegments('El gato duerme', 'El gato descansa')).toStrictEqual([
      { kind: 'equal', text: 'El gato ' },
      { kind: 'removed', text: 'duerme' },
      { kind: 'equal', text: ' ' },
      { kind: 'added', text: 'descansa' }
    ])
  })

  it('emits only the added word with the surrounding equal text', () => {
    expect(wordChangeSegments('La tía estaba.', 'La tía estaba borracha.')).toStrictEqual([
      { kind: 'equal', text: 'La tía estaba ' },
      { kind: 'added', text: 'borracha' },
      { kind: 'equal', text: '.' }
    ])
  })

  it('emits only the removed word with the surrounding equal text', () => {
    expect(wordChangeSegments('La tía estaba borracha.', 'La tía estaba.')).toStrictEqual([
      { kind: 'equal', text: 'La tía estaba ' },
      { kind: 'removed', text: 'borracha' },
      { kind: 'equal', text: '.' }
    ])
  })

  it('keeps a sign joined instead of adding a space', () => {
    expect(wordChangeSegments('La tía estaba borracha.', 'La tía estaba borracha!')).toStrictEqual([
      { kind: 'equal', text: 'La tía estaba borracha' },
      { kind: 'removed', text: '.' },
      { kind: 'added', text: '!' }
    ])
  })

  it('keeps line breaks outside removed and added', () => {
    expect(wordChangeSegments('Uno dos\ntres', 'Uno dos\ncuatro')).toStrictEqual([
      { kind: 'equal', text: 'Uno dos\n' },
      { kind: 'removed', text: 'tres' },
      { kind: 'equal', text: ' ' },
      { kind: 'added', text: 'cuatro' }
    ])
  })

  it('keeps the space after a removed word when the equal run follows in the base', () => {
    expect(wordChangeSegments('A mi casa', 'mi casa')).toStrictEqual([
      { kind: 'removed', text: 'A' },
      { kind: 'equal', text: ' mi casa' }
    ])
    expect(wordChangeSegments('Ya no, dijo.', 'no, dijo.')).toStrictEqual([
      { kind: 'removed', text: 'Ya' },
      { kind: 'equal', text: ' no, dijo.' }
    ])
  })

  it('keeps a surrogate pair whole in removed and added', () => {
    expect(wordChangeSegments('Hola 😀', 'Hola 😁')).toStrictEqual([
      { kind: 'equal', text: 'Hola ' },
      { kind: 'removed', text: '😀' },
      { kind: 'added', text: '😁' }
    ])
  })

  it('keeps words apart on both sides of a change and takes the option inside equal runs', () => {
    expect(wordChangeSegments('A mi casa', 'mi casa')).toStrictEqual([
      { kind: 'removed', text: 'A' },
      { kind: 'equal', text: ' mi casa' }
    ])
    expect(wordChangeSegments('mi casa', 'A mi casa')).toStrictEqual([
      { kind: 'added', text: 'A' },
      { kind: 'equal', text: ' mi casa' }
    ])
    expect(wordChangeSegments('la', 'sí la')).toStrictEqual([
      { kind: 'added', text: 'sí' },
      { kind: 'equal', text: ' la' }
    ])
    expect(wordChangeSegments('sí la', 'la')).toStrictEqual([
      { kind: 'removed', text: 'sí' },
      { kind: 'equal', text: ' la' }
    ])
    expect(wordChangeSegments('casa ,', 'casa,')).toStrictEqual([
      { kind: 'equal', text: 'casa,' }
    ])
  })

  it('holds its drawing invariants over deterministic generated pairs', () => {
    const words = [
      'tía', 'Bunny', 'estaba', 'borracha', 'casa', 'sí', 'la', 'mi', 'El', 'árbol', 'niño',
      'corazón', 'acción', 'pingüino', 'él', 'más', 'día', 'señal', 'después', 'rápido', 'fácil',
      'música', 'joven', 'lápiz', 'canción', 'pañuelo', 'vergüenza', 'leyó', 'oído', 'baúl', 'había'
    ]
    const signs = [',', '.', '!', '?', ';']
    const emojis = ['😀', '😁', '🚀']
    const letterAtEnd = /[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02AF\u1E00-\u1EFF]$/
    const letterAtStart = /^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02AF\u1E00-\u1EFF]/
    let seed = 0x51f15e
    const next = (): number => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      return seed
    }
    const pick = (list: string[]): string => list[next() % list.length] as string
    const makeText = (): string => {
      const count = next() % 9
      let text = ''
      for (let index = 0; index < count; index += 1) {
        if (index > 0) {
          const spacing = next() % 4
          text += spacing === 0 ? '  ' : spacing === 1 ? '\n' : ' '
        }
        text += next() % 10 === 9 ? pick(emojis) : pick(words)
        let signCount = next() % 3
        while (signCount > 0) {
          if (next() % 2 === 0) text += ' '
          text += pick(signs)
          signCount -= 1
        }
      }
      if (next() % 11 === 0) text = ' ' + text
      if (next() % 11 === 0) text = text + ' '
      return text
    }
    const collapse = (text: string): string => text
      .replace(/\s+/g, ' ')
      .replace(/ ([,.!?;])/g, '$1')
      .replace(/^\s+|\s+$/g, '')
    const hasLoneSurrogate = (text: string): boolean => {
      for (let index = 0; index < text.length; index += 1) {
        const code = text.charCodeAt(index)
        if (code >= 0xd800 && code <= 0xdbff) {
          const following = text.charCodeAt(index + 1)
          if (!(following >= 0xdc00 && following <= 0xdfff)) return true
          index += 1
        } else if (code >= 0xdc00 && code <= 0xdfff) {
          return true
        }
      }
      return false
    }
    for (let iteration = 0; iteration < 2000; iteration += 1) {
      const base = makeText()
      const option = makeText()
      const segments = wordChangeSegments(base, option)
      const context = JSON.stringify({ base: base, option: option, segments: segments })
      for (let index = 1; index < segments.length; index += 1) {
        const previous = (segments[index - 1] as { text: string }).text
        const current = (segments[index] as { text: string }).text
        expect(letterAtEnd.test(previous) && letterAtStart.test(current), context).toBe(false)
      }
      const optionText = segments
        .filter((segment) => segment.kind !== 'removed')
        .map((segment) => segment.text)
        .join('')
      const baseText = segments
        .filter((segment) => segment.kind !== 'added')
        .map((segment) => segment.text)
        .join('')
      expect(collapse(optionText), context).toBe(collapse(option))
      expect(collapse(baseText), context).toBe(collapse(base))
      for (const segment of segments) expect(hasLoneSurrogate(segment.text), context).toBe(false)
    }
  })
})
