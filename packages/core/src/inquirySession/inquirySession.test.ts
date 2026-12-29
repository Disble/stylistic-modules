import { describe, expect, it, vi } from 'vitest'
import { inquiryActivityLabel, inquiryExcerpt, InquirySession, splitCitations } from '../index'

const card = {
  id: '0123456789abcdef', type: 'track-change' as const, category: 'Style',
  context: 'The blue boat.', anchor: 'blue', suggestedText: '', justification: 'Redundant.'
}
const surrounding = { before: 'Lake.', after: 'Sunset.' }
const reply = { threadId: 'thread', answer: 'Because…' }
const sourcedReply = {
  threadId: 'thread',
  answer: 'Because [1].',
  sources: [
    { number: 1, title: 'Manual', url: 'https://example.org/manual', kind: 'specialist' as const },
    { number: 2, title: 'Page', url: 'http://example.org/page', kind: 'web' as const, consultedAt: '10/03/2026' }
  ],
  activity: [{ tool: 'search', query: 'blue', outcome: 'ok' as const, durationMs: 12 }],
  webSuggested: true
}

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
          { question: 'Why?', answer: reply.answer, sources: [], activity: [], webSuggested: false, webAllowed: false },
          { question: 'How?', answer: reply.answer, sources: [], activity: [], webSuggested: false, webAllowed: false }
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
        expect(session.turns).toStrictEqual([
          { question: 'Why?', answer: reply.answer, sources: [], activity: [], webSuggested: false, webAllowed: false }
        ])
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

  it('keeps sources, activity and the web suggestion on each completed turn, with empty defaults', () => {
    const ask = vi.fn().mockResolvedValueOnce(sourcedReply).mockResolvedValue(reply)
    const session = new InquirySession(card, surrounding, ask)
    session.edit('Why?')
    return session.send()!.then(() => {
      expect(session.turns).toStrictEqual([
        {
          question: 'Why?', answer: sourcedReply.answer, sources: sourcedReply.sources,
          activity: sourcedReply.activity, webSuggested: true, webAllowed: false
        }
      ])
      session.edit('And?')
      return session.send()!.then(() => {
        expect(session.turns[1]).toStrictEqual({
          question: 'And?', answer: reply.answer, sources: [], activity: [], webSuggested: false, webAllowed: false
        })
      })
    })
  })

  it('repeats the last question with permission in the same thread without touching the draft', () => {
    const allowedReply = { ...sourcedReply, answer: 'Con la web [2].', webSuggested: false as const }
    const ask = vi.fn().mockResolvedValueOnce(sourcedReply).mockResolvedValueOnce(allowedReply)
    const session = new InquirySession(card, surrounding, ask)
    session.edit('  Why? ')
    return session.send()!.then(() => {
      expect(session.canAllowWeb).toBe(true)
      session.edit('  A draft ')
      const allowed = session.allowWeb()
      expect(session.pending).toBe(true)
      expect(session.pendingWeb).toBe(true)
      expect(session.canAllowWeb).toBe(false)
      expect(session.allowWeb()).toBeUndefined()
      expect(session.send()).toBeUndefined()
      expect(ask).toHaveBeenCalledTimes(2)
      expect(ask.mock.calls[1]).toStrictEqual([{ threadId: 'thread', question: 'Why?', allowWeb: true }])
      return allowed!.then(() => {
        expect(session.pending).toBe(false)
        expect(session.pendingWeb).toBe(false)
        expect(session.draft).toBe('  A draft ')
        expect(session.error).toBe('')
        expect(session.turns[1]).toStrictEqual({
          question: 'Why?', answer: allowedReply.answer, sources: allowedReply.sources,
          activity: allowedReply.activity, webSuggested: false, webAllowed: true
        })
        expect(session.canAllowWeb).toBe(false)
      })
    })
  })

  it('allows the web only when the last turn suggested it and nothing is pending', () => {
    const ask = vi.fn().mockResolvedValue(reply)
    const session = new InquirySession(card, surrounding, ask)
    expect(session.canAllowWeb).toBe(false)
    expect(session.allowWeb()).toBeUndefined()
    expect(ask).not.toHaveBeenCalled()
    session.edit('Why?')
    const sent = session.send()
    expect(session.allowWeb()).toBeUndefined()
    return sent!.then(() => {
      expect(session.canAllowWeb).toBe(false)
      expect(session.allowWeb()).toBeUndefined()
      expect(ask).toHaveBeenCalledTimes(1)
    })
  })

  it('leaves the web suggestion available after a failure, without touching the draft', () => {
    const ask = vi.fn()
      .mockResolvedValueOnce(sourcedReply)
      .mockRejectedValueOnce({ code: 'no_model' })
      .mockResolvedValueOnce({ ...sourcedReply, answer: 'Con la web.' })
    const session = new InquirySession(card, surrounding, ask)
    session.edit('Why?')
    return session.send()!.then(() => {
      session.edit(' keep me ')
      const failed = session.allowWeb()!
      expect(session.pendingWeb).toBe(true)
      return failed
    }).then(() => {
      expect(session.pending).toBe(false)
      expect(session.pendingWeb).toBe(false)
      expect(session.error).toContain('modelo')
      expect(session.canAllowWeb).toBe(true)
      expect(session.turns).toHaveLength(1)
      expect(session.draft).toBe(' keep me ')
      return session.allowWeb()!
    }).then(() => {
      expect(ask).toHaveBeenCalledTimes(3)
      expect(ask.mock.calls[1]).toStrictEqual([{ threadId: 'thread', question: 'Why?', allowWeb: true }])
      expect(ask.mock.calls[2]).toStrictEqual([{ threadId: 'thread', question: 'Why?', allowWeb: true }])
      expect(session.error).toBe('')
      expect(session.turns).toHaveLength(2)
      expect(session.turns[1]?.webAllowed).toBe(true)
      expect(session.draft).toBe(' keep me ')
    })
  })

  it('declines the web without sending and closes the suggestion when a new question is asked', () => {
    const askedAgain = { ...sourcedReply, answer: 'Otra.' }
    const ask = vi.fn().mockResolvedValueOnce(sourcedReply).mockResolvedValueOnce(askedAgain)
    const session = new InquirySession(card, surrounding, ask)
    session.edit('Why?')
    return session.send()!.then(() => {
      expect(session.canAllowWeb).toBe(true)
      session.declineWeb()
      expect(session.canAllowWeb).toBe(false)
      expect(session.allowWeb()).toBeUndefined()
      expect(ask).toHaveBeenCalledTimes(1)
      session.edit('Next?')
      const sent = session.send()
      expect(session.canAllowWeb).toBe(false)
      return sent!
    }).then(() => {
      expect(session.turns).toHaveLength(2)
      expect(session.turns[1]?.webAllowed).toBe(false)
      expect(session.turns[1]?.webSuggested).toBe(true)
      expect(session.canAllowWeb).toBe(true)
      expect(ask).toHaveBeenCalledTimes(2)
    })
  })

  it('closes the web suggestion at once when another question is sent, even if it fails', () => {
    const ask = vi.fn().mockResolvedValueOnce(sourcedReply).mockRejectedValueOnce({ code: 'no_model' })
    const session = new InquirySession(card, surrounding, ask)
    session.edit('Why?')
    return session.send()!.then(() => {
      expect(session.canAllowWeb).toBe(true)
      session.edit('Next?')
      const sent = session.send()
      expect(session.canAllowWeb).toBe(false)
      return sent!.then(() => {
        expect(session.pending).toBe(false)
        expect(session.error).toContain('modelo')
        expect(session.canAllowWeb).toBe(false)
        expect(session.turns).toHaveLength(1)
      })
    })
  })
})

describe('splitCitations', () => {
  const sources = [
    { number: 1, title: 'Uno', url: 'https://example.org/1', kind: 'specialist' as const },
    { number: 3, title: 'Tres', url: 'https://example.org/3', kind: 'web' as const }
  ]

  it('splits text and only the citations whose number exists in the turn sources', () => {
    expect(splitCitations('Según [1], como dice [2] y [3].', sources)).toStrictEqual([
      { type: 'text', text: 'Según ' },
      { type: 'citation', number: 1, source: sources[0] },
      { type: 'text', text: ', como dice [2] y ' },
      { type: 'citation', number: 3, source: sources[1] },
      { type: 'text', text: '.' }
    ])
  })

  it('keeps an answer plain without a matching source and returns no parts when empty', () => {
    expect(splitCitations('Sin fuentes [1][2] o [n].', [])).toStrictEqual([
      { type: 'text', text: 'Sin fuentes [1][2] o [n].' }
    ])
    expect(splitCitations('', sources)).toStrictEqual([])
  })

  it('splits adjacent citations at the edges without empty text parts', () => {
    expect(splitCitations('[1][3] fin', sources)).toStrictEqual([
      { type: 'citation', number: 1, source: sources[0] },
      { type: 'citation', number: 3, source: sources[1] },
      { type: 'text', text: ' fin' }
    ])
  })
})

describe('inquiryActivityLabel', () => {
  const activity = (tool: string, outcome: 'ok' | 'error' = 'ok') => ({ tool, query: 'solo', outcome, durationMs: 1200 })

  it('names each tool for the author and says when it failed', () => {
    expect(inquiryActivityLabel(activity('search_rae'))).toBe('Buscó «solo» en la RAE')
    expect(inquiryActivityLabel(activity('read_rae_entry'))).toBe('Leyó «solo» en el Diccionario panhispánico de dudas')
    expect(inquiryActivityLabel(activity('search_web'))).toBe('Buscó «solo» en la web')
    expect(inquiryActivityLabel(activity('search_web', 'error'))).toBe('No se pudo completar: buscar «solo» en la web')
    expect(inquiryActivityLabel(activity('read_rae_entry', 'error'))).toBe('No se pudo completar: leer «solo» en el Diccionario panhispánico de dudas')
  })

  it('keeps a tool from a newer hub visible', () => {
    expect(inquiryActivityLabel(activity('otra'))).toBe('Consultó «solo» en otra fuente')
  })
})
