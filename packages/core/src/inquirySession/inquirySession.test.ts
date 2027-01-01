import { describe, expect, it, vi } from 'vitest'
import {
  inquiryActivityLabel,
  inquiryAttemptSummary,
  inquiryCutStepLabel,
  inquiryExcerpt,
  inquiryInterruptedAnnouncement,
  inquiryNotice,
  InquirySession,
  splitCitations
} from '../index'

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
          { question: 'Why?', answer: reply.answer, sources: [], activity: [], steps: [], webSuggested: false, webAllowed: false },
          { question: 'How?', answer: reply.answer, sources: [], activity: [], steps: [], webSuggested: false, webAllowed: false }
        ])
      })
    })
  })

  it('keeps the next draft and retries the failed question on the same card', () => {
    const ask = vi.fn().mockResolvedValueOnce(reply).mockRejectedValueOnce({ code: 'no_model' }).mockResolvedValue(reply)
    const session = new InquirySession(card, surrounding, ask)
    session.edit('Why?')
    return session.send()!.then(() => {
      session.edit(' Next? ')
      return session.send()!.then(() => {
        expect(session.pending).toBe(false)
        expect(session.draft).toBe('')
        expect(session.turns).toStrictEqual([
          { question: 'Why?', answer: reply.answer, sources: [], activity: [], steps: [], webSuggested: false, webAllowed: false }
        ])
        expect(session.history[1]).toMatchObject({
          kind: 'attempt',
          attempt: { question: 'Next?', failure: { kind: 'other', code: 'no_model' } }
        })
        expect(ask).toHaveBeenCalledTimes(2)
        session.edit(' next draft ')
        return session.retry()!.then(() => {
          expect(ask.mock.calls[2]).toStrictEqual([{ threadId: 'thread', question: 'Next?' }])
          expect(session.turns).toHaveLength(2)
          expect(session.draft).toBe(' next draft ')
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
          activity: sourcedReply.activity, steps: [], webSuggested: true, webAllowed: false
        }
      ])
      session.edit('And?')
      return session.send()!.then(() => {
        expect(session.turns[1]).toStrictEqual({
          question: 'And?', answer: reply.answer, sources: [], activity: [], steps: [], webSuggested: false, webAllowed: false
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
          activity: allowedReply.activity, steps: [], webSuggested: false, webAllowed: true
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

  it('keeps the draft and retries a failed web search with its permission', () => {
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
      expect(session.history[session.history.length - 1]).toMatchObject({
        kind: 'attempt',
        attempt: { failure: { kind: 'other', code: 'no_model' }, webAllowed: true }
      })
      expect(session.turns).toHaveLength(1)
      expect(session.draft).toBe(' keep me ')
      return session.retry()!
    }).then(() => {
      expect(ask).toHaveBeenCalledTimes(3)
      expect(ask.mock.calls[1]).toStrictEqual([{ threadId: 'thread', question: 'Why?', allowWeb: true }])
      expect(ask.mock.calls[2]).toStrictEqual([{ threadId: 'thread', question: 'Why?', allowWeb: true }])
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
      expect(session.turns).toHaveLength(3)
      expect(session.turns[1]).toMatchObject({ webDeclined: true, answer: 'De acuerdo. Me quedo con las fuentes de confianza.' })
      expect(session.turns[2]?.webAllowed).toBe(false)
      expect(session.turns[2]?.webSuggested).toBe(true)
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
        expect(session.history[session.history.length - 1]).toMatchObject({ kind: 'attempt', attempt: { failure: { kind: 'other', code: 'no_model' } } })
        expect(session.canAllowWeb).toBe(false)
        expect(session.turns).toHaveLength(1)
        expect(session.turns[0]?.webSkipped).toBe(true)
      })
    })
  })
})

describe('reading the document around the card', () => {
  it('reads once on the first question and sends the computed paragraph context', () => {
    const ask = vi.fn().mockResolvedValue(reply)
    const reader = vi.fn(() => ({
      paragraphs: ['Párrafo anterior.', '', 'Texto con ancla aquí.', '', 'Párrafo siguiente.'],
      place: { paragraph: 2, from: 10, to: 15 }
    }))
    const session = new InquirySession(card, surrounding, ask, reader)
    session.edit('Why?')
    return session.send()!.then(() => {
      expect(reader).toHaveBeenCalledTimes(1)
      expect(ask.mock.calls[0]?.[0]).toStrictEqual({
        question: 'Why?',
        card,
        surrounding: { before: 'Párrafo anterior.\n\n\n\nTexto con ', after: ' aquí.\n\n\n\nPárrafo siguiente.' }
      })
      session.edit('And?')
      return session.send()!
    }).then(() => {
      expect(reader).toHaveBeenCalledTimes(1)
      expect(ask.mock.calls[1]?.[0]).toStrictEqual({ threadId: 'thread', question: 'And?' })
    })
  })

  it('falls back to the excerpt when the read fails and still asks the question', () => {
    const ask = vi.fn().mockResolvedValue(reply)
    const reader = vi.fn().mockRejectedValue(new Error('word closed'))
    const session = new InquirySession(card, surrounding, ask, reader)
    session.edit('Why?')
    return session.send()!.then(() => {
      expect(reader).toHaveBeenCalledTimes(1)
      expect(ask.mock.calls[0]?.[0]).toStrictEqual({ question: 'Why?', card, surrounding })
    })
  })

  it('caps the old excerpt to the same 2,000 per side with the same safe cut when the document cannot be read', () => {
    const longCard = { ...card, context: new Array(2501).join('a') + 'blue' + new Array(2501).join('b') }
    expect(inquiryExcerpt(longCard)).toStrictEqual({
      before: new Array(2001).join('a'),
      after: new Array(2001).join('b')
    })
    const ask = vi.fn().mockResolvedValue(reply)
    const reader = vi.fn().mockRejectedValue(new Error('word closed'))
    const session = new InquirySession(
      card,
      { before: new Array(2501).join('a'), after: new Array(2501).join('b') },
      ask,
      reader
    )
    session.edit('Why?')
    return session.send()!.then(() => {
      const sent = ask.mock.calls[0]?.[0] as { surrounding: { before: string; after: string } }
      expect(sent.surrounding).toStrictEqual({
        before: new Array(2001).join('a'),
        after: new Array(2001).join('b')
      })
    })
  })

  it('keeps the read surrounding for a retry after a failed first question', () => {
    const ask = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(reply)
    const reader = vi.fn(() => ({ paragraphs: ['Anterior.', '', 'The blue boat.', '', 'Siguiente.'], place: { paragraph: 2, from: 4, to: 8 } }))
    const session = new InquirySession(card, surrounding, ask, reader)
    session.edit('Why?')
    return session.send()!.then(() => {
      expect(session.pending).toBe(false)
      expect(session.history[session.history.length - 1]).toMatchObject({ kind: 'attempt', attempt: { question: 'Why?' } })
      return session.retry()!
    }).then(() => {
      expect(reader).toHaveBeenCalledTimes(1)
      expect(ask.mock.calls[1]?.[0]).toMatchObject({
        question: 'Why?',
        surrounding: { before: 'Anterior.\n\n\n\nThe ', after: ' boat.\n\n\n\nSiguiente.' }
      })
    })
  })

  it('checks permission before reading the text and again before sending', () => {
    const ask = vi.fn().mockResolvedValue(reply)
    const reader = vi.fn(() => ({ paragraphs: ['The blue boat.'], place: { paragraph: 0, from: 4, to: 8 } }))
    const denied = new InquirySession(card, surrounding, ask, reader)
    denied.edit('Why?')
    expect(denied.send(() => false)).toBeUndefined()
    expect(reader).not.toHaveBeenCalled()
    expect(ask).not.toHaveBeenCalled()
    expect(denied.pending).toBe(false)
    expect(denied.draft).toBe('Why?')

    const check = vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false)
    const revoked = new InquirySession(card, surrounding, ask, reader)
    revoked.edit('Why?')
    expect(revoked.send(check)).toBeUndefined()
    expect(check).toHaveBeenCalledTimes(2)
    expect(reader).toHaveBeenCalledTimes(1)
    expect(ask).not.toHaveBeenCalled()
    expect(revoked.pending).toBe(false)
    expect(revoked.draft).toBe('Why?')
  })

  it('cancels a read when the pane is torn down, sending nothing and keeping the draft', () => {
    const ask = vi.fn().mockResolvedValue(reply)
    let finish: ((document: { paragraphs: string[]; place: { paragraph: number; from: number; to: number } }) => void) | undefined
    const pending = {
      then: function (onFulfilled: (document: { paragraphs: string[]; place: { paragraph: number; from: number; to: number } }) => void) {
        finish = onFulfilled
        return undefined
      }
    }
    const reader = vi.fn(() => pending as unknown as Promise<{ paragraphs: string[]; place: { paragraph: number; from: number; to: number } }>)
    const session = new InquirySession(card, surrounding, ask, reader)
    session.edit('Why?')
    session.send(() => true)
    expect(session.pending).toBe(true)
    session.stopPolling()
    expect(session.pending).toBe(false)
    expect(session.draft).toBe('Why?')
    ;(finish as (document: { paragraphs: string[]; place: { paragraph: number; from: number; to: number } }) => void)({ paragraphs: ['The blue boat.'], place: { paragraph: 0, from: 4, to: 8 } })
    expect(ask).not.toHaveBeenCalled()
    expect(session.pending).toBe(false)
  })

  it('waits in the pending state while the read is pending and stops without asking when access is revoked', () => {
    const ask = vi.fn().mockResolvedValue(reply)
    let finish: ((document: { paragraphs: string[]; place: { paragraph: number; from: number; to: number } }) => void) | undefined
    const pending = {
      then: function (onFulfilled: (document: { paragraphs: string[]; place: { paragraph: number; from: number; to: number } }) => void) {
        finish = onFulfilled
        return undefined
      }
    }
    const reader = vi.fn(() => pending as unknown as Promise<{ paragraphs: string[]; place: { paragraph: number; from: number; to: number } }>)
    const session = new InquirySession(card, surrounding, ask, reader)
    session.edit('Why?')
    let allowed = true
    session.send(() => allowed)
    expect(session.pending).toBe(true)
    allowed = false
    ;(finish as (document: { paragraphs: string[]; place: { paragraph: number; from: number; to: number } }) => void)({ paragraphs: ['The blue boat.'], place: { paragraph: 0, from: 4, to: 8 } })
    expect(ask).not.toHaveBeenCalled()
    expect(session.pending).toBe(false)
    expect(session.error).toBe('')
    expect(session.draft).toBe('Why?')
  })
})

describe('splitCitations', () => {
  const sources = [
    { number: 1, title: 'Uno', url: 'https://example.org/1', kind: 'specialist' as const },
    { number: 3, title: 'Tres', url: 'https://example.org/3', kind: 'web' as const }
  ]

  it('splits text and only the citations whose number exists in the turn sources', () => {
    expect(splitCitations('Según [1], como dice [2] y [3].', sources)).toStrictEqual([
      { type: 'text', text: 'Según ', strong: false, emphasized: false },
      { type: 'citation', number: 1, source: sources[0], strong: false, emphasized: false },
      { type: 'text', text: ', como dice [2] y ', strong: false, emphasized: false },
      { type: 'citation', number: 3, source: sources[1], strong: false, emphasized: false },
      { type: 'text', text: '.', strong: false, emphasized: false }
    ])
  })

  it('keeps an answer plain without a matching source and returns no parts when empty', () => {
    expect(splitCitations('Sin fuentes [1][2] o [n].', [])).toStrictEqual([
      { type: 'text', text: 'Sin fuentes [1][2] o [n].', strong: false, emphasized: false }
    ])
    expect(splitCitations('', sources)).toStrictEqual([])
  })

  it('splits adjacent citations at the edges without empty text parts', () => {
    expect(splitCitations('[1][3] fin', sources)).toStrictEqual([
      { type: 'citation', number: 1, source: sources[0], strong: false, emphasized: false },
      { type: 'citation', number: 3, source: sources[1], strong: false, emphasized: false },
      { type: 'text', text: ' fin', strong: false, emphasized: false }
    ])
  })

  it('marks bold and emphasized parts, including citations inside them', () => {
    expect(
      splitCitations('**Fuerte [1]** y *énfasis* y <B>otra</B> y <em>más</em>.', sources)
    ).toStrictEqual([
      { type: 'text', text: 'Fuerte ', strong: true, emphasized: false },
      { type: 'citation', number: 1, source: sources[0], strong: true, emphasized: false },
      { type: 'text', text: ' y ', strong: false, emphasized: false },
      { type: 'text', text: 'énfasis', strong: false, emphasized: true },
      { type: 'text', text: ' y ', strong: false, emphasized: false },
      { type: 'text', text: 'otra', strong: true, emphasized: false },
      { type: 'text', text: ' y ', strong: false, emphasized: false },
      { type: 'text', text: 'más', strong: false, emphasized: true },
      { type: 'text', text: '.', strong: false, emphasized: false }
    ])
  })

  it('combines strong and emphasized marks and accepts bare tags in any case', () => {
    expect(
      splitCitations('**a *b* c** y <STRONG><Em>d</eM></sTrOnG>', [])
    ).toStrictEqual([
      { type: 'text', text: 'a ', strong: true, emphasized: false },
      { type: 'text', text: 'b', strong: true, emphasized: true },
      { type: 'text', text: ' c', strong: true, emphasized: false },
      { type: 'text', text: ' y ', strong: false, emphasized: false },
      { type: 'text', text: 'd', strong: true, emphasized: true }
    ])
  })

  it('leaves leading asterisks on ungrammatical forms literal', () => {
    const text = 'Las formas *dijistes y *vinistes son incorrectas'
    expect(splitCitations(text, [])).toStrictEqual([
      { type: 'text', text: text, strong: false, emphasized: false }
    ])
  })

  it('does not let an unpaired mark block the pair around it', () => {
    expect(splitCitations('**La forma *dijistes es incorrecta**', [])).toStrictEqual([
      { type: 'text', text: 'La forma *dijistes es incorrecta', strong: true, emphasized: false }
    ])
    expect(splitCitations('<b>uno *dos</b>', [])).toStrictEqual([
      { type: 'text', text: 'uno *dos', strong: true, emphasized: false }
    ])
  })

  it('keeps separate italic pairs and a literal asterisk outside a bold pair', () => {
    expect(splitCitations('*dijistes* y *vinistes*', [])).toStrictEqual([
      { type: 'text', text: 'dijistes', strong: false, emphasized: true },
      { type: 'text', text: ' y ', strong: false, emphasized: false },
      { type: 'text', text: 'vinistes', strong: false, emphasized: true }
    ])
    expect(splitCitations('la forma **dijiste**, no *dijistes,', [])).toStrictEqual([
      { type: 'text', text: 'la forma ', strong: false, emphasized: false },
      { type: 'text', text: 'dijiste', strong: true, emphasized: false },
      { type: 'text', text: ', no *dijistes,', strong: false, emphasized: false }
    ])
  })

  it('keeps unpaired marks, empty pairs, spaced stars, tags with attributes and other tags as text', () => {
    const literal = [
      'sin **cerrar y *suelto',
      'vacío **** y <b></b> y ** **',
      'a * b y 2 * 3',
      '<b onclick="x">no</b> <img src=x onerror=alert(1)> <script>alert(1)</script>',
      '<span>otro</span> <u>otro</u>',
      '**ancho\nlínea**'
    ]
    for (let index = 0; index < literal.length; index++) {
      const text = literal[index] as string
      expect(splitCitations(text, [])).toStrictEqual([
        { type: 'text', text: text, strong: false, emphasized: false }
      ])
    }
  })

  it('stays linear on long input', () => {
    const text = new Array(10001).join('<b>x')
    expect(splitCitations(text, [])).toStrictEqual([
      { type: 'text', text: text, strong: false, emphasized: false }
    ])
    const marks = new Array(10001).join('*a ')
    expect(splitCitations(marks, [])).toStrictEqual([
      { type: 'text', text: marks, strong: false, emphasized: false }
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


import {
  inquiryDuration,
  inquiryStepDetail,
  inquiryStepLabel,
  inquiryStepsSummary
} from '../index'
import type { InquiryReply, InquiryStep } from '../index'

const PromiseCtor: any = Function('return Promise')()
function ticks(count: number): Promise<void> {
  let chain = PromiseCtor.resolve()
  for (let index = 0; index < count; index++) chain = chain.then(function () { return undefined })
  return chain
}
function makePromise<T>() {
  let resolve: (value: T) => void = function () {}
  let reject: (error: unknown) => void = function () {}
  const promise: Promise<T> = new PromiseCtor(function (done: (value: T) => void, fail: (error: unknown) => void) {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

const running = (kind: InquiryStep['kind'], extra: Partial<InquiryStep> = {}): InquiryStep => ({
  kind,
  state: 'running',
  durationMs: 1400,
  ...extra
})
const done = (kind: InquiryStep['kind'], extra: Partial<InquiryStep> = {}): InquiryStep => ({
  kind,
  state: 'ok',
  durationMs: 1400,
  ...extra
})
const failed = (kind: InquiryStep['kind'], extra: Partial<InquiryStep> = {}): InquiryStep => ({
  kind,
  state: 'error',
  durationMs: 1400,
  ...extra
})

describe('step texts', () => {
  it('writes each running and done step as the contract says', () => {
    expect(inquiryStepLabel(running('read_card'))).toBe('Leyendo la corrección…')
    expect(inquiryStepLabel(done('read_card'))).toBe('Leyó la corrección')
    expect(inquiryStepLabel(running('search_rae', { query: 'uso' }))).toBe('Buscando «uso» en la RAE…')
    expect(inquiryStepLabel(done('search_rae', { query: 'uso' }))).toBe('Buscó «uso» en la RAE')
    expect(inquiryStepLabel(running('read_rae_entry', { query: 'DPD' }))).toBe('Leyendo «DPD»…')
    expect(inquiryStepLabel(done('read_rae_entry', { query: 'DPD' }))).toBe('Leyó «DPD»')
    expect(inquiryStepLabel(running('search_web', { query: 'dato' }))).toBe('Buscando «dato» en la web…')
    expect(inquiryStepLabel(done('search_web', { query: 'dato' }))).toBe('Buscó «dato» en la web')
    expect(inquiryStepLabel(running('write_answer'))).toBe('Escribiendo la respuesta…')
    expect(inquiryStepLabel(done('write_answer'))).toBe('Escribió la respuesta')
  })

  it('says a failed step in words', () => {
    expect(inquiryStepLabel(failed('read_card'))).toBe('No se pudo completar: leer la corrección')
    expect(inquiryStepLabel(failed('search_rae', { query: 'uso' }))).toBe('No se pudo completar: buscar «uso» en la RAE')
    expect(inquiryStepLabel(failed('read_rae_entry', { query: 'DPD' }))).toBe('No se pudo completar: leer «DPD»')
    expect(inquiryStepLabel(failed('search_web', { query: 'dato' }))).toBe('No se pudo completar: buscar «dato» en la web')
    expect(inquiryStepLabel(failed('write_answer'))).toBe('No se pudo completar: escribir la respuesta')
  })

  it('writes durations with a comma and one decimal, and the summary with the sources and total time', () => {
    expect(inquiryDuration(1400)).toBe('1,4 s')
    expect(inquiryDuration(0)).toBe('0,0 s')
    const one = { number: 1, title: 'Uno', url: 'https://example.org/1', kind: 'specialist' as const }
    const two = { number: 2, title: 'Dos', url: 'https://example.org/2', kind: 'web' as const }
    const steps = [
      done('read_card', { durationMs: 2100 }),
      done('search_rae', { durationMs: 3000, query: 'uso' }),
      done('write_answer', { durationMs: 1500 })
    ]
    expect(inquiryStepsSummary(steps, [])).toBe('Consultó la RAE · Sin citas · 6,6 s')
    expect(inquiryStepsSummary(steps, [], 11600)).toBe('Consultó la RAE · Sin citas · 11,6 s')
    expect(inquiryStepsSummary([
      done('read_card', { durationMs: 2100 }),
      failed('search_rae', { durationMs: 3000, query: 'uso' }),
      done('write_answer', { durationMs: 1500 })
    ], [])).toBe('Respondió sin fuentes · 6,6 s')
    expect(inquiryStepsSummary(steps, [one])).toBe('Consultó 1 fuente · 6,6 s')
    expect(inquiryStepsSummary(steps, [one, two])).toBe('Consultó 2 fuentes · 6,6 s')
    expect(inquiryStepsSummary(steps, [one], 4200)).toBe('Consultó 1 fuente · 4,2 s')
    expect(inquiryStepsSummary(steps, [one], 0)).toBe('Consultó 1 fuente · 0,0 s')
    expect(inquiryStepsSummary(steps, [one], Number.NaN)).toBe('Consultó 1 fuente · 6,6 s')
    expect(inquiryStepsSummary(steps, [one], -5)).toBe('Consultó 1 fuente · 6,6 s')
  })
})

describe('step details', () => {
  const card = {
    id: 'c', type: 'track-change' as const, category: 'Style', context: 'The blue boat.',
    anchor: 'blue', original: 'azul', suggestedText: 'celeste', justification: 'Claridad.'
  }

  it('names the parts of the card really sent as the data used, leaving out the ones that were not sent', () => {
    const pairs = inquiryStepDetail(done('read_card'), {
      card,
      surrounding: { before: 'Antes.', after: 'Después.' }
    })
    expect(pairs).toHaveLength(1)
    expect(pairs[0]?.label).toBe('Datos usados')
    expect(pairs[0]?.value).toBe('Original, propuesta, motivo y texto cercano de esta tarjeta.')
    const comment = { ...card, type: 'comment-only' as const, suggestedText: undefined }
    const only = inquiryStepDetail(done('read_card'), { card: comment, surrounding: { before: '', after: '' } })
    expect(only[0]?.value).toBe('Original y motivo de esta tarjeta.')
    const noReason = inquiryStepDetail(done('read_card'), {
      card: { ...card, justification: undefined },
      surrounding: { before: '', after: '' }
    })
    expect(noReason[0]?.value).toBe('Original y propuesta de esta tarjeta.')
    const noNearby = inquiryStepDetail(done('read_card'), {
      card,
      surrounding: { before: '', after: '' }
    })
    expect(noNearby[0]?.value).toBe('Original, propuesta y motivo de esta tarjeta.')
    const noProposal = inquiryStepDetail(done('read_card'), {
      card: { ...card, suggestedText: undefined },
      surrounding: { before: 'Antes.', after: '' }
    })
    expect(noProposal[0]?.value).toBe('Original, motivo y texto cercano de esta tarjeta.')
  })

  it('shows the query and result of a lookup and invents nothing missing', () => {
    expect(inquiryStepDetail(done('search_web', { query: 'dato', result: '3 resultados' }))).toStrictEqual([
      { label: 'Búsqueda', value: 'dato' },
      { label: 'Resultado', value: '3 resultados' }
    ])
    expect(inquiryStepDetail(done('search_web', { query: 'dato' }))).toStrictEqual([
      { label: 'Búsqueda', value: 'dato' }
    ])
    expect(inquiryStepDetail(done('search_rae'))).toStrictEqual([])
    expect(inquiryStepDetail(done('write_answer'))).toStrictEqual([])
  })
})

interface ScheduledTimer { run: () => void; ms: number; cancelled: boolean }

function fakeScheduler() {
  const queue: ScheduledTimer[] = []
  return {
    queue,
    later(run: () => void, ms: number): () => void {
      const timer: ScheduledTimer = { run, ms, cancelled: false }
      queue.push(timer)
      return () => { timer.cancelled = true }
    },
    runNext(ms: number): void {
      let found: ScheduledTimer | undefined
      for (let index = 0; index < queue.length; index++) {
        const item = queue[index]
        if (item && !item.cancelled && item.ms === ms) { found = item; break }
      }
      if (!found) throw new Error('no timer waiting for ' + ms)
      found.cancelled = true
      found.run()
    },
    pending(): number {
      let count = 0
      for (let index = 0; index < queue.length; index++) {
        if (queue[index] && !queue[index]?.cancelled) count++
      }
      return count
    }
  }
}

function deferredReply() {
  return makePromise<InquiryReply>()
}

describe('progress, steps and models in a session', () => {
  it('creates a new progressId per question, polls the live steps every 500 ms and keeps the final steps', () => {
    const scheduler = fakeScheduler()
    let now = 1000
    const first = deferredReply()
    const ask = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue({ threadId: 'thread', answer: 'Second.' })
    const progressOf = vi.fn().mockResolvedValue([
      { kind: 'read_card' as const, state: 'running' as const, durationMs: 200 }
    ])
    const session = new InquirySession(card, surrounding, ask, undefined, {
      progress: true,
      progressOf,
      later: (run, ms) => scheduler.later(run, ms),
      now: () => now
    })
    const notified: number[] = []
    session.subscribe(() => notified.push(session.pendingSteps.length))
    session.edit('Why?')
    const sent = session.send()!
    const firstRequest = ask.mock.calls[0]?.[0] as { progressId?: string }
    expect(firstRequest.progressId).toMatch(/^[A-Za-z0-9-]{16,64}$/)
    expect(scheduler.queue.map((timer) => timer.ms)).toEqual([500])
    expect(session.pendingSteps).toEqual([])
    scheduler.runNext(500)
    return ticks(6).then(() => {
      expect(progressOf).toHaveBeenCalledWith(firstRequest.progressId)
      expect(session.pendingSteps).toEqual([{ kind: 'read_card', state: 'running', durationMs: 200 }])
      expect(session.pendingStepsAt).toBe(1000)
      expect(notified).toContain(1)
      expect(scheduler.pending()).toBe(1)
      now = 1500
      first.resolve({
        threadId: 'thread', answer: 'Why.', steps: [{ kind: 'write_answer', state: 'ok', durationMs: 1500 }]
      })
      return sent
    }).then(() => {
      expect(session.pendingSteps).toEqual([])
      expect(session.turns[0]?.steps).toEqual([{ kind: 'write_answer', state: 'ok', durationMs: 1500 }])
      expect(scheduler.pending()).toBe(0)
      session.edit('And?')
      const second = session.send()!
      const secondRequest = ask.mock.calls[1]?.[0] as { progressId?: string }
      expect(secondRequest.progressId).toMatch(/^[A-Za-z0-9-]{16,64}$/)
      expect(secondRequest.progressId).not.toBe(firstRequest.progressId)
      return second
    })
  })

  it('ignores a failed poll and lets a late one change nothing after the reply', () => {
    const scheduler = fakeScheduler()
    const polled = makePromise<InquiryStep[]>()
    const pending = deferredReply()
    const ask = vi.fn().mockReturnValueOnce(pending.promise)
    const progressOf = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementationOnce(() => polled.promise)
    const session = new InquirySession(card, surrounding, ask, undefined, {
      progress: true,
      progressOf,
      later: (run, ms) => scheduler.later(run, ms),
      now: function () { return 2000 }
    })
    session.edit('Why?')
    const sent = session.send()!
    scheduler.runNext(500)
    return ticks(6).then(() => {
      expect(session.pendingSteps).toEqual([])
      expect(progressOf).toHaveBeenCalledTimes(1)
      expect(scheduler.pending()).toBe(1)
      scheduler.runNext(500)
      return ticks(6)
    }).then(() => {
      expect(progressOf).toHaveBeenCalledTimes(2)
      pending.resolve({
        threadId: 'thread', answer: 'Done.', steps: [{ kind: 'write_answer', state: 'ok', durationMs: 300 }]
      })
      return sent
    }).then(() => {
      polled.resolve([{ kind: 'read_card', state: 'running', durationMs: 9999 }])
      return ticks(6)
    }).then(() => {
      expect(session.pendingSteps).toEqual([])
      expect(session.turns[0]?.steps).toEqual([{ kind: 'write_answer', state: 'ok', durationMs: 300 }])
      expect(scheduler.pending()).toBe(0)
    })
  })

  it('resumes polling a waiting question when progress comes back, with no second chain', () => {
    const scheduler = fakeScheduler()
    let progressAvailable = true
    let now = 1000
    const pending = deferredReply()
    const ask = vi.fn().mockReturnValueOnce(pending.promise)
    const progressOf = vi.fn().mockResolvedValue([
      { kind: 'read_card' as const, state: 'running' as const, durationMs: 200 }
    ])
    const session = new InquirySession(card, surrounding, ask, undefined, {
      progress: function () { return progressAvailable },
      progressOf,
      later: (run, ms) => scheduler.later(run, ms),
      now: () => now
    })
    session.edit('Why?')
    const sent = session.send()!
    scheduler.runNext(500)
    return ticks(6).then(() => {
      expect(session.pendingSteps).toHaveLength(1)
      expect(scheduler.pending()).toBe(1)
      progressAvailable = false
      scheduler.runNext(500)
      return ticks(6)
    }).then(() => {
      expect(scheduler.pending()).toBe(0)
      progressAvailable = true
      session.resumePolling()
      expect(scheduler.pending()).toBe(1)
      session.resumePolling()
      expect(scheduler.pending()).toBe(1)
      now = 2000
      scheduler.runNext(500)
      return ticks(6)
    }).then(() => {
      expect(progressOf).toHaveBeenCalledTimes(2)
      expect(session.pendingStepsAt).toBe(2000)
      expect(scheduler.pending()).toBe(1)
      pending.resolve({ threadId: 'thread', answer: 'Why.' })
      return sent
    }).then(() => {
      expect(scheduler.pending()).toBe(0)
    })
  })

  it('stops polling on stopPolling and later polls do not register', () => {
    const scheduler = fakeScheduler()
    const polled = makePromise<InquiryStep[]>()
    const progressOf = vi.fn(() => polled.promise)
    const ask = vi.fn().mockReturnValue(deferredReply().promise)
    const session = new InquirySession(card, surrounding, ask, undefined, {
      progress: true,
      progressOf,
      later: (run, ms) => scheduler.later(run, ms),
      now: function () { return 5000 }
    })
    session.edit('Why?')
    session.send()
    scheduler.runNext(500)
    return ticks(6).then(() => {
      session.stopPolling()
      polled.resolve([{ kind: 'read_card', state: 'running', durationMs: 50 }])
      return ticks(6)
    }).then(() => {
      expect(session.pendingSteps).toEqual([])
      expect(session.pendingStepsAt).toBe(0)
      expect(scheduler.pending()).toBe(0)
    })
  })

  it('does not send a progressId or poll without progress announced', () => {
    const ask = vi.fn().mockResolvedValue(reply)
    const progressOf = vi.fn().mockResolvedValue([])
    const scheduler = fakeScheduler()
    const session = new InquirySession(card, surrounding, ask, undefined, {
      progressOf,
      later: (run, ms) => scheduler.later(run, ms)
    })
    session.edit('Why?')
    return session.send()!.then(() => {
      expect(ask.mock.calls[0]?.[0]).not.toHaveProperty('progressId')
      expect(scheduler.queue).toEqual([])
      expect(progressOf).not.toHaveBeenCalled()
    })
  })

  it('keeps the usual model first and marked, and applies a chosen model to the next question and the web repeat', () => {
    const first = { ...sourcedReply, webSuggested: true }
    const ask = vi.fn().mockResolvedValueOnce(first).mockResolvedValue(reply)
    const session = new InquirySession(card, surrounding, ask, undefined, {
      models: [{ id: 'a/one', name: 'Uno' }, { id: 'b/two', name: 'Dos' }],
      defaultModel: 'b/two'
    })
    expect(session.modelOptions).toStrictEqual([
      { id: 'b/two', name: 'Dos', isDefault: true },
      { id: 'a/one', name: 'Uno', isDefault: false }
    ])
    expect(session.selectedModel).toBe('b/two')
    session.edit('Why?')
    return session.send()!.then(() => {
      expect(ask.mock.calls[0]?.[0]).not.toHaveProperty('model')
      session.chooseModel('a/one')
      expect(session.selectedModel).toBe('a/one')
      const allowed = session.allowWeb()!
      expect((ask.mock.calls[1]?.[0] as { model?: string }).model).toBe('a/one')
      return allowed
    }).then(() => {
      session.edit('Next?')
      return session.send()!
    }).then(() => {
      expect((ask.mock.calls[2]?.[0] as { model?: string }).model).toBe('a/one')
    })
  })

  it('keeps the conversation and chosen model after a 409 no_model and retries with it without switching', () => {
    const ask = vi.fn()
      .mockRejectedValueOnce({ code: 'no_model' })
      .mockResolvedValue(reply)
    const session = new InquirySession(card, surrounding, ask, undefined, {
      models: [{ id: 'a/one', name: 'Uno' }],
      defaultModel: 'a/one'
    })
    session.chooseModel('a/one')
    session.edit('Why?')
    return session.send()!.then(() => {
      expect(session.history[session.history.length - 1]).toMatchObject({ kind: 'attempt', attempt: { failure: { kind: 'other', code: 'no_model' } } })
      expect(session.draft).toBe('')
      expect(session.turns).toEqual([])
      expect(session.selectedModel).toBe('a/one')
      return session.retry()!
    }).then(() => {
      expect((ask.mock.calls[1]?.[0] as { model?: string }).model).toBe('a/one')
      expect(session.turns).toHaveLength(1)
    })
  })

  it('keeps the real elapsed time of a reply for the summary', () => {
    const session = new InquirySession(card, surrounding, vi.fn().mockResolvedValue({
      threadId: 'thread', answer: 'Because.', elapsedMs: 4200,
      steps: [{ kind: 'write_answer', state: 'ok', durationMs: 1000 }]
    }))
    session.edit('Why?')
    return session.send()!.then(() => {
      expect(session.turns[0]?.elapsedMs).toBe(4200)
      expect(inquiryStepsSummary(session.turns[0]?.steps ?? [], session.turns[0]?.sources ?? [], session.turns[0]?.elapsedMs)).toBe('Respondió sin fuentes · 4,2 s')
    })
  })

  it.each([null, {}, { threadId: 'thread' }, { answer: 'A' }, { threadId: 4, answer: 'A' }])(
    'ends a malformed reply (%j) as an ordinary failed question, keeps the draft and lets the author retry by hand',
    function (malformed) {
      const ask = vi.fn()
        .mockResolvedValueOnce(malformed as never)
        .mockResolvedValueOnce(reply)
      const session = new InquirySession(card, surrounding, ask)
      session.edit('Why?')
      return session.send()!.then(function () {
        expect(session.pending).toBe(false)
        expect(session.history[session.history.length - 1]).toMatchObject({ kind: 'attempt', attempt: { failure: { kind: 'other' } } })
        expect(session.turns).toEqual([])
        return session.retry()!.then(function () {
          expect(session.turns).toHaveLength(1)
          expect(session.draft).toBe('')
        })
      })
    }
  )

  it('derives steps from an old reply that carries activity but no steps', () => {
    const source = { number: 1, title: 'Manual', url: 'https://example.org/manual', kind: 'specialist' as const }
    const oldReply = {
      threadId: 'thread',
      answer: 'Because.',
      sources: [source],
      activity: [
        { tool: 'search_rae', query: 'uso', outcome: 'ok' as const, durationMs: 1400 },
        { tool: 'search_web', query: 'dato', outcome: 'error' as const, durationMs: 200 }
      ]
    }
    const session = new InquirySession(card, surrounding, vi.fn().mockResolvedValue(oldReply))
    session.edit('Why?')
    return session.send()!.then(() => {
      const steps = session.turns[0]?.steps ?? []
      expect(steps).toStrictEqual([
        { kind: 'search_rae', query: 'uso', state: 'ok', durationMs: 1400 },
        { kind: 'search_web', query: 'dato', state: 'error', durationMs: 200 }
      ])
      expect(inquiryStepsSummary(steps, session.turns[0]?.sources ?? [])).toBe('Consultó 1 fuente · 1,6 s')
    })
  })

  it('sends alternatives true in the first question and follow-ups only when announced', () => {
    const ask = vi.fn().mockResolvedValue(reply)
    const without = new InquirySession(card, surrounding, ask)
    without.edit('Why?')
    return without.send()!.then(() => {
      expect(ask.mock.calls[0]?.[0]).not.toHaveProperty('alternatives')
      without.edit('And?')
      return without.send()!.then(() => {
        expect(ask.mock.calls[1]?.[0]).not.toHaveProperty('alternatives')
        const announcedAsk = vi.fn().mockResolvedValue(reply)
        const announced = new InquirySession(card, surrounding, announcedAsk, undefined, { alternatives: true })
        announced.edit('Why?')
        return announced.send()!.then(() => {
          expect(announcedAsk.mock.calls[0]?.[0]).toMatchObject({ alternatives: true })
          announced.edit('And?')
          return announced.send()!.then(() => {
            expect(announcedAsk.mock.calls[1]?.[0]).toMatchObject({ alternatives: true })
          })
        })
      })
    })
  })

  it('keeps valid alternatives in the completed turn next to sources and ignores malformed ones', () => {
    const alternatives = {
      title: 'Otras formas',
      options: [{ intent: 'Mantiene el tono.', text: 'La tía Bunny estaba ebria.' }]
    }
    const firstReply = { ...sourcedReply, alternatives: alternatives }
    const ask = vi.fn()
      .mockResolvedValueOnce(firstReply)
      .mockResolvedValueOnce(reply)
      .mockResolvedValueOnce({ ...reply, alternatives: { title: 'Sin opciones', options: [] } })
    const session = new InquirySession(card, surrounding, ask)
    session.edit('Why?')
    return session.send()!.then(() => {
      expect(session.turns[0]?.alternatives).toStrictEqual(alternatives)
      expect(session.turns[0]).toMatchObject({ sources: sourcedReply.sources, alternatives: alternatives })
      session.edit('And?')
      return session.send()!.then(() => {
        expect(session.turns[1]).not.toHaveProperty('alternatives')
        session.edit('One more?')
        return session.send()!.then(() => {
          expect(session.turns[2]).not.toHaveProperty('alternatives')
          expect(session.turns[2]?.answer).toBe(reply.answer)
        })
      })
    })
  })
})

describe('the current proposal in a session', () => {
  const proposalCard = { ...card, suggestedText: 'celeste' }
  const reply = { threadId: 'thread', answer: 'Because.' }

  it('shows the current proposal without changing the captured card', () => {
    const session = new InquirySession(proposalCard, surrounding, vi.fn().mockResolvedValue(reply))
    session.setProposal('turquesa')
    expect(session.card.suggestedText).toBe('celeste')
    expect(session.currentCard.suggestedText).toBe('turquesa')
  })

  it('sends currentText only in follow-ups, only when announced and only when the proposal differs from the first question', () => {
    const ask = vi.fn().mockResolvedValue(reply)
    const session = new InquirySession(proposalCard, surrounding, ask, undefined, { proposalText: true })
    session.edit('Why?')
    return session.send()!.then(() => {
      expect(ask.mock.calls[0]?.[0]).toStrictEqual({ question: 'Why?', card: proposalCard, surrounding })
      session.setProposal('turquesa')
      session.edit('And?')
      return session.send()!
    }).then(() => {
      expect(ask.mock.calls[1]?.[0]).toStrictEqual({ threadId: 'thread', question: 'And?', currentText: 'turquesa' })
      const silent = vi.fn().mockResolvedValue(reply)
      const without = new InquirySession(proposalCard, surrounding, silent)
      without.edit('Why?')
      return without.send()!.then(() => {
        without.setProposal('turquesa')
        without.edit('And?')
        return without.send()!
      }).then(() => {
        expect(silent.mock.calls[1]?.[0]).not.toHaveProperty('currentText')
        const firstAsk = vi.fn().mockResolvedValue(reply)
        const first = new InquirySession(proposalCard, surrounding, firstAsk, undefined, { proposalText: true })
        first.setProposal('turquesa')
        first.edit('Why?')
        return first.send()!.then(() => {
          expect(firstAsk.mock.calls[0]?.[0]).toMatchObject({ card: { suggestedText: 'turquesa' } })
          expect(firstAsk.mock.calls[0]?.[0]).not.toHaveProperty('currentText')
        })
      })
    })
  })
})

describe('continuity of an inquiry', () => {
  const modelOptions = [
    { id: 'a/uno', name: 'Uno', provider: 'Proveedor A', isDefault: true },
    { id: 'b/dos', name: 'Dos', provider: 'Proveedor B', isDefault: false }
  ]

  it('stops immediately, calls the hub without waiting and ignores the late reply and its failure', () => {
    const late = deferredReply()
    const stopOf = vi.fn().mockRejectedValue(new Error('stop failed'))
    const ask = vi.fn().mockReturnValue(late.promise)
    const session = new InquirySession(card, surrounding, ask, undefined, {
      progress: true,
      stopOf,
      models: modelOptions,
      defaultModel: 'a/uno',
      later: () => () => undefined
    })
    session.edit('¿Por qué?')
    const sent = session.send()!
    expect(session.draft).toBe('')
    session.edit('Siguiente borrador')
    const progressId = (ask.mock.calls[0]?.[0] as { progressId?: string }).progressId
    session.stop()
    expect(session.pending).toBe(false)
    expect(session.draft).toBe('Siguiente borrador')
    expect(stopOf).toHaveBeenCalledWith(progressId)
    expect(session.history).toHaveLength(1)
    expect(session.history[0]).toMatchObject({
      kind: 'attempt',
      attempt: {
        question: '¿Por qué?',
        failure: { kind: 'stopped', model: 'a/uno', provider: 'Proveedor A' },
        steps: [],
        retried: false
      }
    })
    const stopped = session.history[0]
    expect(stopped?.kind === 'attempt' ? inquiryNotice(stopped.attempt.failure, undefined, []) : undefined)
      .toMatchObject({ kind: 'stopped', title: 'Detuviste la respuesta' })
    session.chooseModel('b/dos')
    expect(stopped?.kind === 'attempt' ? inquiryNotice(stopped.attempt.failure, 'b/dos', modelOptions) : undefined)
      .toMatchObject({ kind: 'stopped', actions: [{ id: 'retry', label: 'Reintentar con Dos', primary: true }] })
    late.resolve(reply)
    return sent.then(() => {
      expect(session.history).toHaveLength(1)
      expect(session.turns).toEqual([])
    })
  })

  it('reads the partial text without marks or citation numbers while waiting and keeps it on interruption', () => {
    const scheduler = fakeScheduler()
    const pending = deferredReply()
    const progress = vi.fn().mockResolvedValue({
      steps: [{ kind: 'write_answer', state: 'running', durationMs: 300 }],
      partial: 'Texto **escrito** con [1] cita.'
    })
    const session = new InquirySession(card, surrounding, vi.fn().mockReturnValue(pending.promise), undefined, {
      progress: true,
      progressOf: progress,
      later: (run, ms) => scheduler.later(run, ms)
    })
    session.edit('¿Por qué?')
    const sent = session.send()!
    scheduler.runNext(500)
    return ticks(4).then(() => {
      expect(session.pendingPartial).toBe('Texto escrito con cita.')
      session.stop()
      const stopped = session.history[session.history.length - 1]
      expect(stopped).toMatchObject({
        kind: 'attempt',
        attempt: {
          partial: 'Texto escrito con cita.',
          steps: [{ kind: 'write_answer', state: 'running', durationMs: 300 }]
        }
      })
      if (stopped?.kind === 'attempt') {
        expect(inquiryCutStepLabel(stopped.attempt.steps[0]!)).toBe('Escribiendo la respuesta · sin terminar')
        expect(inquiryAttemptSummary(stopped.attempt)).toBe('Sin terminar · 0,3 s')
        const notice = inquiryNotice(stopped.attempt.failure, undefined, [])
        expect(inquiryInterruptedAnnouncement(stopped.attempt, notice)).toBe(
          'Detuviste la respuesta. La respuesta quedó incompleta. Puedes reintentar.'
        )
      }
      pending.resolve(reply)
      return sent
    })
  })

  it('records each failure kind, offers the right notice and retries the same question with its web permission', () => {
    const firstReply = { ...sourcedReply, webSuggested: true }
    const ask = vi
      .fn()
      .mockResolvedValueOnce(firstReply)
      .mockRejectedValueOnce(new Error('sin respuesta'))
      .mockResolvedValueOnce(reply)
      .mockRejectedValueOnce({ code: 'quota' })
      .mockRejectedValueOnce({ code: 'no_model' })
    const session = new InquirySession(card, surrounding, ask, undefined, {
      models: modelOptions,
      defaultModel: 'a/uno',
      progress: false
    })
    session.edit('¿Por qué?')
    return session.send()!.then(() => {
      session.edit('Siguiente borrador')
      return session.allowWeb()!
    }).then(() => {
      const connection = session.history[session.history.length - 1]
      expect(connection?.kind === 'attempt' ? connection.attempt.failure : undefined)
        .toMatchObject({ kind: 'connection', model: 'a/uno', provider: 'Proveedor A' })
      const notice = inquiryNotice(
        connection?.kind === 'attempt' ? connection.attempt.failure : { kind: 'other' },
        'a/uno',
        modelOptions
      )
      expect(notice).toMatchObject({
        kind: 'warning',
        title: 'Se cortó la conexión',
        help: 'Comprueba la red y que el Hub siga abierto.',
        actions: [{ id: 'retry', label: 'Reintentar', primary: true }]
      })
      expect(connection?.kind === 'attempt' ? inquiryInterruptedAnnouncement(connection.attempt, notice) : '')
        .toBe('Se cortó la conexión. Puedes reintentar.')
      session.chooseModel('b/dos')
      expect(inquiryNotice(connection?.kind === 'attempt' ? connection.attempt.failure : { kind: 'other' }, 'b/dos', modelOptions).actions[0])
        .toMatchObject({ id: 'retry', label: 'Reintentar con Dos', primary: true })
      const retried = session.retry()!
      expect(session.pending).toBe(true)
      expect(session.pendingWeb).toBe(true)
      expect(session.draft).toBe('Siguiente borrador')
      expect(ask.mock.calls[2]).toMatchObject([{ threadId: 'thread', question: '¿Por qué?', allowWeb: true, model: 'b/dos' }])
      return retried
    }).then(() => {
      expect(session.history[session.history.length - 1]).toMatchObject({ kind: 'turn', turn: { webAllowed: true, answer: reply.answer } })
      session.chooseModel('a/uno')
      session.edit('Otra pregunta')
      return session.send()!
    }).then(() => {
      const quota = session.history[session.history.length - 1]
      expect(quota?.kind === 'attempt' ? quota.attempt.failure.kind : undefined).toBe('quota')
      const failure = quota?.kind === 'attempt' ? quota.attempt.failure : { kind: 'other' as const }
      const quotaNotice = inquiryNotice(failure, 'a/uno', modelOptions)
      expect(quotaNotice).toMatchObject({
        title: 'Cuota de Proveedor A agotada',
        help: 'Elige un modelo de otro proveedor para esta consulta o cambia el predeterminado en el Hub.'
      })
      expect(quotaNotice.actions).toEqual([
        { id: 'change-model', label: 'Cambiar modelo', primary: true },
        { id: 'retry', label: 'Reintentar', primary: false }
      ])
      expect(inquiryNotice(failure, 'b/dos', modelOptions)).toMatchObject({
        title: 'Cuota de Proveedor A agotada',
        actions: [{ id: 'retry', label: 'Reintentar con Dos', primary: true }]
      })
      expect(inquiryNotice(failure, 'b/dos', modelOptions).help).toBeUndefined()
      return session.retry()!
    }).then(() => {
      const other = session.history[session.history.length - 1]
      expect(other?.kind === 'attempt' ? other.attempt.failure : undefined).toMatchObject({ kind: 'other', code: 'no_model' })
      const failure = other?.kind === 'attempt' ? other.attempt.failure : { kind: 'other' as const }
      expect(inquiryNotice(failure, 'a/uno', modelOptions)).toMatchObject({
        title: 'Selecciona un modelo para las consultas en Stylistic Hub.',
        actions: [{ id: 'retry', label: 'Reintentar', primary: false }]
      })
      expect(inquiryNotice(failure, 'b/dos', modelOptions).actions[0]).toMatchObject({
        label: 'Reintentar con Dos',
        primary: true
      })
    })
  })

  it('keeps the earlier partial text when a retry writes nothing and labels the summary as a retry', () => {
    const scheduler = fakeScheduler()
    const firstAsk = deferredReply()
    const ask = vi.fn().mockReturnValueOnce(firstAsk.promise).mockRejectedValueOnce({ code: 'connection' })
    const progress = vi.fn().mockResolvedValue({
      steps: [{ kind: 'write_answer', state: 'running', durationMs: 100 }],
      partial: 'Algo escrito'
    })
    const session = new InquirySession(card, surrounding, ask, undefined, {
      progress: true,
      progressOf: progress,
      later: (run, ms) => scheduler.later(run, ms)
    })
    session.edit('¿Por qué?')
    const sent = session.send()!
    scheduler.runNext(500)
    return ticks(4).then(() => {
      session.pausePolling()
      firstAsk.reject(new Error('sin respuesta'))
      return sent
    }).then(() => {
      session.resumePolling()
      expect(session.history[session.history.length - 1]).toMatchObject({ kind: 'attempt', attempt: { partial: 'Algo escrito' } })
      return session.retry()!
    }).then(() => {
      const second = session.history[session.history.length - 1]
      expect(second).toMatchObject({
        kind: 'attempt',
        attempt: { partial: 'Algo escrito', retried: true, keptEarlierPartial: true, steps: [] }
      })
      expect(second?.kind === 'attempt' ? inquiryAttemptSummary(second.attempt) : '').toBe('Reintento sin respuesta')
    })
  })

  it('keeps the declined web answer locally and marks a skipped permission when another question follows', () => {
    const ask = vi.fn().mockResolvedValueOnce({ ...sourcedReply, webSuggested: true })
    const session = new InquirySession(card, surrounding, ask)
    session.edit('¿Por qué?')
    return session.send()!.then(() => {
      session.declineWeb()
      expect(ask).toHaveBeenCalledTimes(1)
      const declined = session.turns[session.turns.length - 1]
      expect(declined).toMatchObject({
        webDeclined: true,
        answer: 'De acuerdo. Me quedo con las fuentes de confianza.',
        sources: []
      })
      expect(session.canAllowWeb).toBe(false)

      const askAgain = vi
        .fn()
        .mockResolvedValueOnce({ ...sourcedReply, webSuggested: true })
        .mockResolvedValueOnce({ threadId: 'thread', answer: 'Otra.' })
      const second = new InquirySession(card, surrounding, askAgain)
      second.edit('¿Por qué?')
      return second.send()!.then(() => {
        second.edit('¿Otra?')
        return second.send()!
      }).then(() => {
        expect(second.turns[0]?.webSkipped).toBe(true)
        expect(askAgain.mock.calls[1]).toStrictEqual([{ threadId: 'thread', question: '¿Otra?' }])
      })
    })
  })

})
