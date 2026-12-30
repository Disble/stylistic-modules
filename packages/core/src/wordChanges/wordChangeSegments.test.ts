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
})
