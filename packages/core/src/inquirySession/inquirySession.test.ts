import { describe, expect, it, vi } from 'vitest'
import { inquiryExcerpt, InquirySession } from '../index'

const card = {
  id: '0123456789abcdef', type: 'track-change' as const, category: 'Style',
  context: 'The blue boat.', anchor: 'blue', suggestedText: '', justification: 'Redundant.'
}
const surrounding = { before: 'Lake.', after: 'Sunset.' }
const reply = { threadId: 'thread', answer: 'Because…' }

describe('InquirySession', () => {
  it('uses only the local context and never guesses between repeated anchors', () => {
    expect(inquiryExcerpt(card)).toStrictEqual({ before: 'The ', after: ' boat.' })
    expect(inquiryExcerpt({ ...card, context: 'blue on blue' })).toStrictEqual({ before: '', after: '' })
    expect(inquiryExcerpt({ ...card, context: 'unrelated' })).toStrictEqual({ before: '', after: '' })
  })

  it('captures once, asks once while busy, then sends only the thread and next question', () => {
    const ask = vi.fn().mockResolvedValue(reply)
    const source = { ...card, history: 'private' }
    const session = new InquirySession(source, surrounding, ask)
    source.anchor = 'changed'
    session.edit('  Why? ')
    const sent = session.send()
    expect(session.pending).toBe(true)
    session.send()
    expect(ask.mock.calls).toStrictEqual([[{ question: 'Why?', card, surrounding }]])
    return sent!.then(() => {
      expect(session.pending).toBe(false)
      expect(session.draft).toBe('')
      session.edit('How?')
      return session.send()!.then(() => {
        expect(ask.mock.calls[1]).toStrictEqual([{ threadId: 'thread', question: 'How?' }])
        expect(session.turns).toStrictEqual([
          { question: 'Why?', answer: reply.answer }, { question: 'How?', answer: reply.answer }
        ])
      })
    })
  })

  it('preserves the exact failed draft and turns for a manual retry on the same card', () => {
    const ask = vi.fn().mockResolvedValueOnce(reply).mockRejectedValueOnce({ code: 'no_model' }).mockResolvedValue(reply)
    const session = new InquirySession(card, surrounding, ask)
    session.edit('Why?')
    return session.send()!.then(() => {
      session.edit(' Next? ')
      return session.send()!.then(() => {
        expect(session.pending).toBe(false)
        expect(session.error).toContain('modelo')
        expect(session.draft).toBe(' Next? ')
        expect(session.turns).toStrictEqual([{ question: 'Why?', answer: reply.answer }])
        expect(ask).toHaveBeenCalledTimes(2)
        return session.send()!.then(() => {
          expect(ask.mock.calls[2]).toStrictEqual([{ threadId: 'thread', question: 'Next?' }])
          expect(session.error).toBe('')
          expect(session.turns).toHaveLength(2)
        })
      })
    })
  })

  it('does not submit blank or oversized questions or leak a thread to the next card', () => {
    const ask = vi.fn().mockResolvedValue(reply)
    const one = new InquirySession(card, surrounding, ask)
    const two = new InquirySession({ ...card, id: 'fedcba9876543210' }, surrounding, ask)
    one.edit('Why?')
    return one.send()!.then(() => {
      two.edit('  ')
      two.send()
      const limit = new Array(4001).join('a')
      two.edit(limit + 'b')
      two.send()
      expect(ask).toHaveBeenCalledTimes(1)
      expect(two.turns).toHaveLength(0)
      two.edit(limit)
      return two.send()!.then(() => {
        expect(ask.mock.calls[1]).toStrictEqual([{ question: limit, card: two.card, surrounding }])
        expect(two.card.id).toBe('fedcba9876543210')
      })
    })
  })
})
