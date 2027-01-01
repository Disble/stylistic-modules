import { describe, expect, it } from 'vitest'
import {
  KNOWN_CATEGORIES,
  NO_RESULTS_FILTER,
  RESULTS_FILTER_STATES,
  clearResultsFilterGroup,
  countResultsFilters,
  countSelectedResultsFilters,
  matchesResultsFilter,
  toggleResultsFilterCategory,
  toggleResultsFilterState
} from '../index'
import type { ResultsFilterCard, ResultsFilterSelection } from '../index'

type MatrixRow = [string, number, number, number, number]

/** Counts of Por revisar, accepted, rejected and not-applied cards of one category. */
const MATRIX: readonly MatrixRow[] = [
  ['estilo', 29, 50, 31, 2],
  ['puntuacion', 10, 20, 14, 3],
  ['lexico', 11, 16, 10, 1],
  ['gramatica', 8, 13, 8, 2],
  ['tipografia', 0, 0, 0, 0],
  ['ortografia', 12, 29, 11, 4]
]

/** Builds the synthetic cards of the artboard matrix, with Por revisar cards in the pending state. */
function matrixCards(): ResultsFilterCard[] {
  const cards: ResultsFilterCard[] = []
  for (let rowIndex = 0; rowIndex < MATRIX.length; rowIndex++) {
    const row = MATRIX[rowIndex] as MatrixRow
    const category = row[0]
    const label = KNOWN_CATEGORIES.filter((known) => known.key === category)[0]?.label ?? category
    const pending = row[1]
    const accepted = row[2]
    const rejected = row[3]
    const failed = row[4]
    for (let i = 0; i < pending; i++) cards.push({ category: label, state: 'pending' })
    for (let i = 0; i < accepted; i++) cards.push({ category, state: 'accepted' })
    for (let i = 0; i < rejected; i++) cards.push({ category: label.toUpperCase(), state: 'rejected' })
    for (let i = 0; i < failed; i++) cards.push({ category, state: 'failed' })
  }
  return cards
}

/** A selection with the given categories and states. */
function selection(categories: readonly string[], states: ResultsFilterSelection['states']): ResultsFilterSelection {
  return { categories, states }
}

describe('results filters selection', () => {
  it('starts with nothing chosen in either group', () => {
    expect(NO_RESULTS_FILTER).toEqual({ categories: [], states: [] })
    expect(countSelectedResultsFilters(NO_RESULTS_FILTER)).toBe(0)
    expect(RESULTS_FILTER_STATES).toEqual(['pending', 'accepted', 'rejected', 'failed'])
  })

  it('toggles several categories at once in their fixed order and removes the ones chosen again', () => {
    const one = toggleResultsFilterCategory(NO_RESULTS_FILTER, 'ortografia')
    const two = toggleResultsFilterCategory(one, 'estilo')
    const three = toggleResultsFilterCategory(two, 'Puntuación')

    expect(three.categories).toEqual(['estilo', 'puntuacion', 'ortografia'])
    expect(three.states).toEqual([])
    expect(toggleResultsFilterCategory(three, 'estilo')).toEqual(selection(['puntuacion', 'ortografia'], []))
    expect(countSelectedResultsFilters(three)).toBe(3)
  })

  it('toggles several states at once in their fixed order and removes the ones chosen again', () => {
    const one = toggleResultsFilterState(NO_RESULTS_FILTER, 'failed')
    const two = toggleResultsFilterState(one, 'accepted')
    const three = toggleResultsFilterState(two, 'rejected')

    expect(three.states).toEqual(['accepted', 'rejected', 'failed'])
    expect(three.categories).toEqual([])
    expect(toggleResultsFilterState(three, 'rejected')).toEqual(selection([], ['accepted', 'failed']))
    expect(countSelectedResultsFilters(three)).toBe(3)

    const four = toggleResultsFilterState(three, 'pending')
    expect(four.states).toEqual(['pending', 'accepted', 'rejected', 'failed'])
    expect(four.categories).toEqual([])
    expect(toggleResultsFilterState(four, 'accepted')).toEqual(selection([], ['pending', 'rejected', 'failed']))
    expect(countSelectedResultsFilters(four)).toBe(4)
  })

  it('clears only the chosen group and leaves the other one alone', () => {
    const chosen = selection(['estilo', 'ortografia'], ['rejected', 'failed'])

    expect(clearResultsFilterGroup(chosen, 'categories')).toEqual(selection([], ['rejected', 'failed']))
    expect(clearResultsFilterGroup(chosen, 'states')).toEqual(selection(['estilo', 'ortografia'], []))
    expect(clearResultsFilterGroup(NO_RESULTS_FILTER, 'categories')).toBe(NO_RESULTS_FILTER)
    expect(countSelectedResultsFilters(chosen)).toBe(4)
  })
})

describe('results filters counts', () => {
  it('shows every category and state with its count under no selection, Por revisar in pending', () => {
    const counts = countResultsFilters(matrixCards(), NO_RESULTS_FILTER)

    expect(counts.categoriesAll).toBe(284)
    expect(counts.statesAll).toBe(284)
    expect(counts.categories).toEqual({
      estilo: 112,
      puntuacion: 47,
      lexico: 38,
      gramatica: 31,
      tipografia: 0,
      ortografia: 56
    })
    expect(counts.states).toEqual({ pending: 70, accepted: 128, rejected: 74, failed: 12 })
  })

  it('respects the other group choice and counts Todas as the total under it', () => {
    const chosen = selection(['estilo', 'ortografia'], ['rejected', 'failed'])
    const counts = countResultsFilters(matrixCards(), chosen)

    expect(counts.categoriesAll).toBe(86)
    expect(counts.categories).toEqual({
      estilo: 33,
      puntuacion: 17,
      lexico: 11,
      gramatica: 10,
      tipografia: 0,
      ortografia: 15
    })
    expect(counts.statesAll).toBe(168)
    expect(counts.states).toEqual({ pending: 41, accepted: 79, rejected: 42, failed: 6 })
  })

  it('counts an unknown category only in Todas and keeps its cards in the default list', () => {
    const cards: ResultsFilterCard[] = [
      { category: 'estilo', state: null },
      { category: 'Cohesión', state: 'accepted' },
      { category: 'Registro', state: null }
    ]

    const all = countResultsFilters(cards, NO_RESULTS_FILTER)
    expect(all.categoriesAll).toBe(3)
    expect(all.statesAll).toBe(3)
    expect(all.categories.estilo).toBe(1)
    expect(all.states.accepted).toBe(1)
    expect(cards.filter((card) => matchesResultsFilter(card, NO_RESULTS_FILTER))).toHaveLength(3)

    const chosen = selection(['estilo'], [])
    expect(countResultsFilters(cards, chosen).categoriesAll).toBe(3)
    expect(cards.filter((card) => matchesResultsFilter(card, chosen))).toHaveLength(1)
  })

  it('counts Por revisar cards in pending and leaves confirming cards out of every state filter but inside the state total', () => {
    const cards: ResultsFilterCard[] = [
      { category: 'estilo', state: 'pending' },
      { category: 'estilo', state: null },
      { category: 'estilo', state: 'accepted' }
    ]
    const chosen = selection(['estilo'], ['accepted'])
    const counts = countResultsFilters(cards, chosen)

    expect(counts.categoriesAll).toBe(1)
    expect(counts.categories.estilo).toBe(1)
    expect(counts.statesAll).toBe(3)
    expect(counts.states).toEqual({ pending: 1, accepted: 1, rejected: 0, failed: 0 })
    expect(cards.filter((card) => matchesResultsFilter(card, chosen))).toEqual([
      { category: 'estilo', state: 'accepted' }
    ])
  })

  it('matches Por revisar cards with the pending state, excludes confirming cards and combines with a category', () => {
    const cards: ResultsFilterCard[] = [
      { category: 'estilo', state: 'pending' },
      { category: 'ortografia', state: 'pending' },
      { category: 'estilo', state: null },
      { category: 'estilo', state: 'accepted' },
      { category: 'estilo', state: 'rejected' }
    ]
    const pendingOnly = selection([], ['pending'])
    expect(cards.filter((card) => matchesResultsFilter(card, pendingOnly))).toEqual([
      { category: 'estilo', state: 'pending' },
      { category: 'ortografia', state: 'pending' }
    ])

    const pendingCounts = countResultsFilters(cards, pendingOnly)
    expect(pendingCounts.categoriesAll).toBe(2)
    expect(pendingCounts.statesAll).toBe(5)
    expect(pendingCounts.categories.estilo).toBe(1)
    expect(pendingCounts.categories.ortografia).toBe(1)
    expect(pendingCounts.states).toEqual({ pending: 2, accepted: 1, rejected: 1, failed: 0 })

    const both = selection(['estilo'], ['pending'])
    expect(cards.filter((card) => matchesResultsFilter(card, both))).toEqual([
      { category: 'estilo', state: 'pending' }
    ])
    const bothCounts = countResultsFilters(cards, both)
    expect(bothCounts.categoriesAll).toBe(2)
    expect(bothCounts.categories.estilo).toBe(1)
    expect(bothCounts.categories.ortografia).toBe(1)
    expect(bothCounts.statesAll).toBe(4)
    expect(bothCounts.states).toEqual({ pending: 1, accepted: 1, rejected: 1, failed: 0 })
  })

  it('adds cards inside a group and combines the two groups with AND', () => {
    const cards: ResultsFilterCard[] = [
      { category: 'estilo', state: 'accepted' },
      { category: 'estilo', state: 'rejected' },
      { category: 'lexico', state: 'rejected' },
      { category: 'ortografia', state: 'rejected' }
    ]
    const chosen = selection(['estilo', 'lexico'], ['rejected', 'failed'])

    expect(cards.filter((card) => matchesResultsFilter(card, chosen))).toEqual([
      { category: 'estilo', state: 'rejected' },
      { category: 'lexico', state: 'rejected' }
    ])
  })
})
