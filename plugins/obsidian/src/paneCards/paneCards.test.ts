import { describe, expect, it } from 'vitest'
import type { ResultsPanelCardState } from '@stylistic/ui'
import type { Card } from '../review/review.types'
import { cardsMatchPanel, toLedgerEntries } from './paneCards'
import { suggestionOf } from './paneCards.helpers'

/** A pending card of an invented note. */
function card(id: string, extra: Partial<Card> = {}): Card {
  return { id, category: 'gramatica', type: 'track-change', context: 'Ellas llego tarde.', anchor: 'llego', proposed: 'llegaron', justification: 'El sujeto es plural.', severity: 'high', status: 'pending', ...extra }
}

/** The panel's card for a suggestion id, in the given group and state. */
function panelCard(id: string, state: ResultsPanelCardState['state'], extra: Partial<ResultsPanelCardState> = {}): ResultsPanelCardState {
  const group = state === 'pending' ? 'active' : 'processed'
  return { cardGroup: group, feedbackComment: '', feedbackOpen: false, hideActions: group !== 'active', isFailed: false, isNotFoundFailure: false, isResolving: false, state, suggestion: suggestionOf(card(id)), ...extra }
}

describe('toLedgerEntries', () => {
  it('turns a pending card into the pending entry of a suggestion the pane can show', () => {
    const [entry] = toLedgerEntries([card('a', { original: 'llegó', category: 'gramatica' })])
    expect(entry?.review).toEqual({ kind: 'pending' })
    expect(entry?.suggestion).toEqual({ id: 'a', context: 'Ellas llego tarde.', anchor: 'llegó', suggestedText: 'llegaron', justification: 'El sujeto es plural.', category: 'Gramática', severity: 'high', type: 'track-change' })
  })

  it('shows the anchor when the card has no located text, the key of a category it does not know, and a medium severity when the review saved none', () => {
    const [entry] = toLedgerEntries([card('a', { category: 'desconocida', severity: undefined })])
    expect(entry?.suggestion).toMatchObject({ anchor: 'llego', category: 'desconocida', severity: 'medium' })
  })

  it('leaves the replacement out of a comment-only suggestion', () => {
    const [entry] = toLedgerEntries([card('a', { type: 'comment-only', proposed: undefined })])
    expect(entry?.suggestion).toMatchObject({ type: 'comment-only' })
    expect(entry?.suggestion).not.toHaveProperty('suggestedText')
  })

  it('records an accepted card as resolved with accept and a rejected one with reject', () => {
    const entries = toLedgerEntries([card('a', { status: 'accepted' }), card('b', { status: 'rejected' })])
    expect(entries.map((entry) => entry.review)).toEqual([{ kind: 'resolved', action: 'accept' }, { kind: 'resolved', action: 'reject' }])
  })

  it('records a card that was not applied with the reason, message and stage of its failure', () => {
    const failed = (reason: string) => toLedgerEntries([card('a', { status: 'not-applied', failure: { reason, message: 'No se pudo.', stage: 'anchor' } })])[0]?.review
    expect(failed('not-found')).toEqual({ kind: 'apply-failed', reason: 'not-found', message: 'No se pudo.', stage: 'anchor' })
    expect(failed('text-changed')).toMatchObject({ reason: 'paragraph-changed' })
    expect(failed('ambiguous')).toMatchObject({ reason: 'ambiguous' })
    expect(failed('algo-nuevo')).toMatchObject({ reason: 'command-error' })
  })

  it('records a card that was not applied without a failure as not found', () => {
    expect(toLedgerEntries([card('a', { status: 'not-applied' })])[0]?.review).toMatchObject({ kind: 'apply-failed', reason: 'not-found', message: '' })
  })
})

describe('cardsMatchPanel', () => {
  it('matches when the panel holds the same cards in the same states, in any order', () => {
    const cards = [card('a'), card('b', { status: 'accepted' }), card('c', { status: 'not-applied' })]
    const panel = [panelCard('c', 'error', { cardGroup: 'failed', isFailed: true }), panelCard('b', 'accepted'), panelCard('a', 'pending')]
    expect(cardsMatchPanel(cards, panel)).toBe(true)
  })

  it('does not match when a card is missing, extra or in another state', () => {
    expect(cardsMatchPanel([card('a')], [])).toBe(false)
    expect(cardsMatchPanel([], [panelCard('a', 'pending')])).toBe(false)
    expect(cardsMatchPanel([card('a')], [panelCard('a', 'accepted')])).toBe(false)
    expect(cardsMatchPanel([card('a', { status: 'not-applied' })], [panelCard('a', 'pending')])).toBe(false)
  })

  it('does not match when the same card id has other text', () => {
    expect(cardsMatchPanel([card('a', { context: 'Otra frase.' })], [panelCard('a', 'pending')])).toBe(false)
    expect(cardsMatchPanel([card('a', { original: 'otro' })], [panelCard('a', 'pending')])).toBe(false)
    expect(cardsMatchPanel([card('a', { proposed: 'otra' })], [panelCard('a', 'pending')])).toBe(false)
    expect(cardsMatchPanel([card('a', { justification: 'Otro motivo.' })], [panelCard('a', 'pending')])).toBe(false)
  })

  it('lets a card the panel is still resolving stand for any answer the author can give', () => {
    const resolving = [panelCard('a', 'pending', { cardGroup: 'processed', isResolving: true, hideActions: true })]
    expect(cardsMatchPanel([card('a', { status: 'accepted' })], resolving)).toBe(true)
    expect(cardsMatchPanel([card('a', { status: 'rejected' })], resolving)).toBe(true)
    expect(cardsMatchPanel([card('a')], resolving)).toBe(true)
    expect(cardsMatchPanel([card('a', { status: 'not-applied' })], resolving)).toBe(false)
  })
})

describe('update fields in the Obsidian cards', () => {
  it('carries the saved proposal fields and consulted data into the shared ledger and compares them', () => {
    const [entry] = toLedgerEntries([card('a', { proposed: 'turquesa', initialText: 'celeste', origin: 'alternative', consulted: true })])
    expect(entry).toMatchObject({ initialText: 'celeste', origin: 'alternative', consulted: true })
    const [old] = toLedgerEntries([card('b')])
    expect(old).not.toHaveProperty('initialText')
    expect(old).not.toHaveProperty('consulted')
    const changed = card('a', { initialText: 'celeste', origin: 'alternative', consulted: true })
    expect(cardsMatchPanel([changed], [panelCard('a', 'pending', { initialText: 'celeste', origin: 'author', consulted: true })])).toBe(false)
    expect(cardsMatchPanel([changed], [panelCard('a', 'pending', { initialText: 'celeste', origin: 'alternative', consulted: true })])).toBe(true)
    expect(cardsMatchPanel([changed], [panelCard('a', 'pending', { initialText: 'celeste', origin: 'alternative' })])).toBe(false)
  })
})
