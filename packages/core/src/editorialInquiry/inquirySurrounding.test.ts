import { describe, expect, it } from 'vitest'
import { inquirySurrounding } from '../index'

const card = (context: string, anchor: string) => ({ context, anchor })
const NARRATIVE = 'La narrativa de fondo sigue detrás del bloque breve.'
const CURRENT = 'Frase actual con ancla final.'
const ANCHOR = 'ancla'

function fill(size: number, char: string): string {
  return new Array(size + 1).join(char)
}

function surrounded(note: string, context: string, anchor: string) {
  const from = note.indexOf(anchor)
  return inquirySurrounding({ text: note, range: { from, to: from + anchor.length } }, card(context, anchor))
}

function shortBlockCase(shortBlock: string, middle: string[] = []) {
  const note = [NARRATIVE, '', ...middle, shortBlock, '', CURRENT].join('\n')
  const prefix = middle.length > 0 ? middle.join('\n\n') + '\n\n' : ''
  expect(surrounded(note, CURRENT, ANCHOR)).toEqual({
    before: `${NARRATIVE}\n\n${prefix}${shortBlock}\n\nFrase actual con `,
    after: ' final.'
  })
}

describe('inquirySurrounding', () => {
  it('keeps a centred hash alone and the narrative paragraph behind it', () => {
    shortBlockCase('   #   ')
  })

  it('keeps PARTE 4 and the narrative paragraph behind it', () => {
    shortBlockCase('PARTE 4')
  })

  it('keeps a chapter title, an empty line and a part title before the current paragraph', () => {
    const note = [NARRATIVE, '', 'Capítulo primero', '', 'PARTE 4', '', CURRENT].join('\n')
    expect(surrounded(note, CURRENT, ANCHOR)).toEqual({
      before: `${NARRATIVE}\n\nCapítulo primero\n\nPARTE 4\n\nFrase actual con `,
      after: ' final.'
    })
  })

  it('keeps * * * and the narrative paragraph behind it', () => {
    shortBlockCase('* * *')
  })

  it('keeps ⁂ and the narrative paragraph behind it', () => {
    shortBlockCase('⁂')
  })

  it('keeps a line with only an emoji and the narrative paragraph behind it', () => {
    shortBlockCase('🙂')
  })

  it('keeps a block in another alphabet and the narrative paragraph behind it', () => {
    shortBlockCase('第一章')
  })

  it('keeps five one-word dialogue lines and the narrative paragraph behind them', () => {
    const note = [NARRATIVE, '', 'Sí', 'No', 'Bueno', 'Claro', 'Vale', '', CURRENT].join('\n')
    expect(surrounded(note, CURRENT, ANCHOR)).toEqual({
      before: `${NARRATIVE}\n\nSí\nNo\nBueno\nClaro\nVale\n\nFrase actual con `,
      after: ' final.'
    })
  })

  it('puts the card in the first block with only the side that exists', () => {
    const note = ['Ancla al inicio.', '', 'Siguiente bloque.', '', 'Otro bloque.'].join('\n')
    expect(surrounded(note, 'Ancla al inicio.', 'Ancla')).toEqual({
      before: '',
      after: ' al inicio.\n\nSiguiente bloque.\n\nOtro bloque.'
    })
  })

  it('puts the card in the last block with only the side that exists', () => {
    const note = ['Anterior bloque.', '', 'Bloque medio.', '', 'Último con ancla.'].join('\n')
    expect(surrounded(note, 'Último con ancla.', ANCHOR)).toEqual({
      before: 'Anterior bloque.\n\nBloque medio.\n\nÚltimo con ',
      after: '.'
    })
  })

  it('leaves both sides empty when the document has no text beyond the card', () => {
    expect(surrounded('ancla', 'ancla', 'ancla')).toEqual({ before: '', after: '' })
  })

  it('takes whole blocks from the nearest outwards by the 500 and 150 rule on both sides', () => {
    const rows: { name: string; blocks: string[]; take: number }[] = [
      { name: '300,400 -> 300', blocks: [fill(300, 'a'), fill(400, 'b')], take: 1 },
      { name: '300,150 -> both', blocks: [fill(300, 'a'), fill(150, 'b')], take: 2 },
      {
        name: '40,30,60,45,400 -> first four',
        blocks: [fill(40, 'a'), fill(30, 'b'), fill(60, 'c'), fill(45, 'd'), fill(400, 'e')],
        take: 4
      },
      { name: '7 (PARTE 4),700 -> both', blocks: ['PARTE 4', fill(700, 'b')], take: 2 },
      { name: '1 (#),1800 -> both', blocks: ['#', fill(1800, 'b')], take: 2 },
      { name: '1800 -> whole', blocks: [fill(1800, 'a')], take: 1 },
      { name: '300,1800 -> 300', blocks: [fill(300, 'a'), fill(1800, 'b')], take: 1 },
      { name: '120,1800 -> both', blocks: [fill(120, 'a'), fill(1800, 'b')], take: 2 },
      { name: '15,31,900 chapter part paragraph -> all three', blocks: [fill(15, 'a'), fill(31, 'b'), fill(900, 'c')], take: 3 },
      { name: '500 -> whole', blocks: [fill(500, 'a')], take: 1 },
      { name: '500,1 -> only 500', blocks: [fill(500, 'a'), fill(1, 'b')], take: 1 },
      { name: 'nothing on that side -> only current', blocks: [], take: 0 }
    ]
    for (const row of rows) {
      const taken = row.blocks.slice(0, row.take)
      const beforeLines = [...taken].reverse()
      const beforeNote = [...beforeLines, CURRENT].join('\n')
      expect(surrounded(beforeNote, CURRENT, ANCHOR), `${row.name} before`).toEqual({
        before: (beforeLines.length > 0 ? beforeLines.join('\n') + '\n' : '') + 'Frase actual con ',
        after: ' final.'
      })
      const afterNote = [CURRENT, ...row.blocks].join('\n')
      expect(surrounded(afterNote, CURRENT, ANCHOR), `${row.name} after`).toEqual({
        before: 'Frase actual con ',
        after: ' final.' + (taken.length > 0 ? '\n' + taken.join('\n') : '')
      })
    }
  })

  it('keeps a document without line breaks as only the current paragraph', () => {
    const note = 'Texto sin saltos con ancla al final.'
    expect(surrounded(note, note, ANCHOR)).toEqual({
      before: 'Texto sin saltos con ',
      after: ' al final.'
    })
  })

  it('takes an 1800 neighbour whole with a 100 character current part', () => {
    const current = 'ancla' + fill(100, 'c')
    const neighbour = fill(1800, 'n')
    expect(surrounded([current, neighbour].join('\n'), current, ANCHOR)).toEqual({
      before: '',
      after: fill(100, 'c') + '\n' + neighbour
    })
  })

  it('cuts an 1800 neighbour at a sentence end to fit 2,000 with a 600 character current part', () => {
    const current = 'ancla' + fill(600, 'c')
    const neighbour = fill(1398, 'n') + '.' + fill(401, 'n')
    expect(surrounded([current, neighbour].join('\n'), current, ANCHOR)).toEqual({
      before: '',
      after: fill(600, 'c') + '\n' + fill(1398, 'n') + '.'
    })
  })

  it('cuts a 17,000 character neighbour at a sentence end to at most 2,000', () => {
    const block = fill(1991, 'a') + '.' + fill(15008, 'a')
    const result = surrounded([CURRENT, block].join('\n'), CURRENT, ANCHOR)
    expect(result).toEqual({
      before: 'Frase actual con ',
      after: ' final.\n' + fill(1991, 'a') + '.'
    })
    expect(result?.after.length).toBeLessThanOrEqual(2000)
  })

  it('cuts a 17,000 character neighbour at a blank space when it has no sentence end', () => {
    const block = fill(1980, 'a') + ' ' + fill(15019, 'a')
    expect(surrounded([CURRENT, block].join('\n'), CURRENT, ANCHOR)).toEqual({
      before: 'Frase actual con ',
      after: ' final.\n' + fill(1980, 'a')
    })
  })

  it('cuts a current part of 3,000 to at most 2,000 and takes no neighbour', () => {
    const current = 'ancla' + fill(1999, 'x') + '.' + fill(1000, 'y')
    const note = [current, 'Vecino.'].join('\n')
    expect(surrounded(note, current, ANCHOR)).toEqual({
      before: '',
      after: fill(1999, 'x') + '.'
    })
  })

  it('bounds a side of spaced sentences to 2,000 plain characters and cuts at a sentence end', () => {
    let block = ''
    for (let index = 0; index < 120; index++) block += 'Una frase con espacios. '
    const current = 'ancla parte cercana.'
    const result = surrounded([current, block].join('\n'), current, ANCHOR)
    expect(result?.after.length).toBeLessThanOrEqual(2000)
    expect(result?.after.slice(0, 20)).toBe(' parte cercana.\nUna ')
    expect(result?.after.slice(-1)).toBe('.')
  })

  it('does not let thousands of blank characters pass the 2,000 ceiling', () => {
    const block = fill(5000, ' ')
    const result = surrounded([CURRENT, block].join('\n'), CURRENT, ANCHOR)
    expect(result?.after.length).toBeLessThanOrEqual(2000)
    expect(result?.after.slice(0, 7)).toBe(' final.')
  })

  it('keeps whole blocks from a text tail and starts after the range end across two paragraphs', () => {
    const paragraphs = ['Antes.', '', 'Empieza la cita aquí.', 'Sigue la cita hasta el final.', '', 'Después.']
    const note = paragraphs.join('\n')
    const from = note.indexOf('la cita', note.indexOf('Empieza'))
    const to = note.indexOf(' hasta', note.indexOf('Sigue'))
    expect(inquirySurrounding({ text: note, range: { from, to } }, card('Empieza la cita aquí.', 'cita'))).toEqual({
      before: 'Antes.\n\nEmpieza ',
      after: ' hasta el final.\n\nDespués.'
    })
  })

  it('keeps the next paragraph after an empty one when the range ends at the paragraph end', () => {
    const paragraphs = ['Actual con ancla.', '', 'Siguiente real.', 'Otro más.']
    const note = paragraphs.join('\n')
    expect(surrounded(note, 'Actual con ancla.', 'ancla.')).toEqual({
      before: 'Actual con ',
      after: '\n\nSiguiente real.\nOtro más.'
    })
  })

  it('accepts only one match of the context and the anchor when the host has no place', () => {
    const unique = { paragraphs: ['Uno ancla fin.', 'Otro texto.'] }
    expect(inquirySurrounding(unique, card('Uno ancla fin.', 'ancla'))).toEqual({
      before: 'Uno ',
      after: ' fin.\n\nOtro texto.'
    })
    expect(inquirySurrounding({ paragraphs: ['Ancla aquí.', 'Ancla aquí.'] }, card('Ancla aquí.', 'Ancla'))).toBeUndefined()
    expect(inquirySurrounding({ paragraphs: ['El ancla y el ancla.'] }, card('El ancla y el ancla.', 'ancla'))).toBeUndefined()
    expect(inquirySurrounding({ paragraphs: ['Sin coincidencia.'] }, card('El ancla.', 'ancla'))).toBeUndefined()
  })

  it('keeps every block and empty entry of a paragraphs document in order', () => {
    const document = { paragraphs: ['Antes.', '', '#', '', 'Actual ancla.'], place: { paragraph: 4, from: 7, to: 12 } }
    expect(inquirySurrounding(document, card('Actual ancla.', 'ancla'))).toEqual({
      before: 'Antes.\n\n\n\n#\n\n\n\nActual ',
      after: '.'
    })
  })

  it('never cuts a surrogate pair at the end of the after side', () => {
    const block = fill(1991, 'a') + '😀z'
    const result = surrounded([CURRENT, block].join('\n'), CURRENT, ANCHOR)
    expect(result?.after).toBe(' final.\n' + fill(1991, 'a'))
  })

  it('never cuts a surrogate pair at the start of the before side', () => {
    const current = fill(1998, 'c') + ANCHOR
    const previous = fill(600, 'p') + '😀'
    const result = surrounded([previous, current].join('\n'), current, ANCHOR)
    const before = result?.before ?? ''
    expect(before.length).toBeLessThanOrEqual(2000)
    expect(before.slice(before.length - fill(1998, 'c').length)).toBe(fill(1998, 'c'))
    expect(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(before)).toBe(false)
    expect(/(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(before)).toBe(false)
  })

  it('never splits a CRLF at the end of the after side', () => {
    const current = ANCHOR + fill(1999, 'c')
    const note = current + '\r\n' + fill(600, 'n')
    const result = inquirySurrounding({ text: note, range: { from: 0, to: ANCHOR.length } }, card(current, ANCHOR))
    expect(result?.after).toBe(fill(1999, 'c'))
  })

  it('never splits a CRLF at the start of the before side', () => {
    const current = fill(1999, 'c') + ANCHOR
    const note = fill(600, 'p') + '\r\n' + current
    const from = note.indexOf(ANCHOR)
    const result = inquirySurrounding({ text: note, range: { from: from, to: from + ANCHOR.length } }, card(current, ANCHOR))
    expect(result?.before).toBe(fill(1999, 'c'))
  })

  it('finds the place from the tracked range of a note text', () => {
    const note = 'Primero.\n\nEl ancla está aquí.\n\nÚltimo.'
    expect(surrounded(note, 'El ancla está aquí.', 'ancla')).toEqual({
      before: 'Primero.\n\nEl ',
      after: ' está aquí.\n\nÚltimo.'
    })
  })
})
