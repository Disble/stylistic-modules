import { describe, expect, it } from 'vitest'
import { NO_RESULTS_FILTER } from '@stylistic/core'
import type { Item } from '../item/item.types'
import { applyStatusMessage, countFilters, discardToastMessage, filterCardOf, filterItems, filterStateOf, groupOf, isReviewFinished, progressOf, sortByGroup, stripCopy, summaryText } from './results'

/** Builds a card item for the tests. */
function item(id: string, status: Item['status'], category = 'estilo', reason?: string): Item {
  const out: Item = {
    suggestion: { id: id, context: 'c', anchor: id, justification: 'j', category: category, severity: 'low', type: 'track-change', suggestedText: 'x' },
    status: status,
    tag: 'stylistic:track-change:' + id
  }
  if (reason) out.reason = reason
  return out
}

/** No card is being resolved. */
const NONE = {}

describe('groups and buckets', () => {
  it('puts marked cards to review, settled ones among the reviewed and failed ones last', () => {
    const items = [item('f', 'failed'), item('a', 'accepted'), item('m', 'marked')]
    expect(items.map(groupOf)).toEqual(['failed', 'processed', 'active'])
    expect(sortByGroup(items, NONE).map(function (i) { return i.suggestion.id })).toEqual(['m', 'a', 'f'])
  })

  it('maps Por revisar cards to pending, keeps confirming cards without a state and maps closed cards to failed', () => {
    const m = item('m', 'marked')
    expect(sortByGroup([m, item('n', 'marked')], { m: true }).map(function (i) { return i.suggestion.id })).toEqual(['n', 'm'])
    expect(filterStateOf(m, NONE)).toBe('pending')
    expect(filterStateOf(m, { m: true })).toBeNull()
    expect(filterStateOf(item('p', 'pending'), NONE)).toBe('pending')
    expect(filterStateOf(item('c', 'closed'), NONE)).toBe('failed')
    expect(filterStateOf(item('a', 'accepted'), NONE)).toBe('accepted')
    expect(filterStateOf(item('r', 'rejected'), NONE)).toBe('rejected')
    expect(filterStateOf(item('f', 'failed'), NONE)).toBe('failed')
    expect(filterStateOf(item('m2', 'marked'), { m2: true })).toBeNull()
    expect(filterStateOf(item('a2', 'accepted'), { a2: true })).toBeNull()
  })
})

describe('filters', () => {
  const items = [
    item('a', 'accepted', 'Estilo'),
    item('r', 'rejected', 'Ortografía'),
    item('m', 'marked', 'Estilo'),
    item('u', 'marked', 'Cohesión'),
    item('f', 'closed', 'Estilo')
  ]

  it('maps a card to its category and decision state', () => {
    expect(filterCardOf(items[0] as Item, NONE)).toEqual({ category: 'Estilo', state: 'accepted' })
    expect(filterCardOf(items[2] as Item, NONE)).toEqual({ category: 'Estilo', state: 'pending' })
  })

  it('counts every category and state with the shared core rules, leaving unknown categories in Todas', () => {
    const counts = countFilters(items, NONE, NO_RESULTS_FILTER)
    expect(counts.categoriesAll).toBe(5)
    expect(counts.statesAll).toBe(5)
    expect(counts.categories.estilo).toBe(3)
    expect(counts.categories.ortografia).toBe(1)
    expect(counts.categories.tipografia).toBe(0)
    expect(counts.states).toEqual({ pending: 2, accepted: 1, rejected: 1, failed: 1 })
  })

  it('filters by category and state with the shared core rules and keeps unknown cards in the default list', () => {
    expect(filterItems(items, NONE, NO_RESULTS_FILTER)).toEqual(items)
    expect(filterItems(items, NONE, { categories: ['estilo'], states: [] }).map(function (i) { return i.suggestion.id })).toEqual(['a', 'm', 'f'])
    expect(filterItems(items, NONE, { categories: [], states: ['failed'] }).map(function (i) { return i.suggestion.id })).toEqual(['f'])
    expect(filterItems(items, NONE, { categories: [], states: ['pending'] }).map(function (i) { return i.suggestion.id })).toEqual(['m', 'u'])
    expect(filterItems(items, NONE, { categories: ['estilo'], states: ['pending'] }).map(function (i) { return i.suggestion.id })).toEqual(['m'])
    expect(filterItems(items, { m: true }, { categories: [], states: ['pending'] }).map(function (i) { return i.suggestion.id })).toEqual(['u'])
    expect(filterItems(items, NONE, { categories: ['estilo', 'ortografia'], states: ['accepted', 'rejected'] }).map(function (i) { return i.suggestion.id })).toEqual(['a', 'r'])
  })
})

describe('summaryText', () => {
  it('says how much is left', () => {
    const p = progressOf([item('a', 'marked'), item('b', 'accepted'), item('c', 'marked')], NONE, 0)
    expect(summaryText(p, false)).toBe('Te faltan 2 de 3 sugerencias aplicadas por revisar. 1 ya resuelta.')
  })

  it('says none was resolved yet, in the singular and with the selection scope', () => {
    expect(summaryText(progressOf([item('a', 'marked')], NONE, 0), true)).toBe('Sobre selección — Te faltan 1 de 1 sugerencia aplicada por revisar. Todavía no resolviste ninguna.')
  })

  it('says nothing is left, with the resolved count', () => {
    expect(summaryText(progressOf([item('a', 'accepted'), item('b', 'rejected')], NONE, 0), false)).toBe('Ya no te quedan sugerencias aplicadas por revisar. 2 ya resueltas.')
  })

  it('appends the failures and the chunk errors', () => {
    const p = progressOf([item('a', 'marked'), item('n', 'failed', 'estilo', 'not-found'), item('o', 'failed', 'estilo', 'conflict')], NONE, 2)
    expect(summaryText(p, false)).toBe(
      'Te faltan 1 de 1 sugerencia aplicada por revisar. Todavía no resolviste ninguna. 1 no encontrada(s) en el texto. 1 no pudo/pudieron aplicarse. 2 fragmento(s) con error.'
    )
  })

  it('says there is nothing applied', () => {
    expect(summaryText(progressOf([item('n', 'failed')], NONE, 0), false)).toBe('No hay sugerencias aplicadas para revisar. 1 no pudo/pudieron aplicarse.')
  })

  it('counts a card Word has not confirmed as still remaining', () => {
    expect(progressOf([item('a', 'accepted')], { a: true }, 0).remaining).toBe(1)
  })
})

describe('isReviewFinished', () => {
  it('is true when every card is settled, failed ones included, and there is at least one', () => {
    expect(isReviewFinished([item('a', 'accepted'), item('f', 'failed')], NONE)).toBe(true)
    expect(isReviewFinished([item('a', 'accepted'), item('m', 'marked')], NONE)).toBe(false)
    expect(isReviewFinished([item('a', 'accepted')], { a: true })).toBe(false)
    expect(isReviewFinished([], NONE)).toBe(false)
  })
})

describe('copy', () => {
  it('writes the strip with and without the profile sentence', () => {
    expect(stripCopy(1, undefined)).toEqual({ title: '1 cambio marcado en tu documento', note: 'Revísalos aquí o con el control de cambios de Word.' })
    expect(stripCopy(3, 'pending').note).toBe('Revísalos aquí o con el control de cambios de Word. Tu perfil de estilo se actualiza en segundo plano.')
    expect(stripCopy(3, 'updated').note).toContain('ya está al día.')
    expect(stripCopy(3, 'failed').note).toBe('Revísalos aquí o con el control de cambios de Word.')
  })

  it('writes the status bar message for each outcome', () => {
    expect(applyStatusMessage([item('a', 'marked')], false)).toBe('1 sugerencia(s) insertada(s) como Track Changes.')
    expect(applyStatusMessage([item('a', 'marked'), item('n', 'failed', 'estilo', 'not-found'), item('o', 'failed')], true)).toBe('1 aplicada(s), 1 no encontrada(s), 1 fallida(s) (selección).')
    expect(applyStatusMessage([item('n', 'failed')], false)).toBe('Ninguna sugerencia pudo aplicarse al documento actual.')
  })

  it('writes the discard toast', () => {
    expect(discardToastMessage(1)).toBe('1 sugerencia descartada')
    expect(discardToastMessage(3)).toBe('3 sugerencias descartadas')
  })
})
