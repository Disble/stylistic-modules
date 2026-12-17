import { describe, expect, it } from 'vitest'
import { buildApplyStatusMessage, buildDiscardToastMessage, buildResultsStripCopy, buildReviewProgressProblems, buildReviewProgressSummary } from './results.helpers'

describe('buildReviewProgressSummary', () => {
  const cases: [string, boolean, number, number, number, string][] = [
    ['nothing applied', false, 0, 0, 0, 'No hay sugerencias aplicadas para revisar.'],
    ['nothing applied, selection', true, 0, 0, 0, 'Sobre selección — No hay sugerencias aplicadas para revisar.'],
    ['all remaining resolved', false, 3, 0, 0, 'Ya no te quedan sugerencias aplicadas por revisar.'],
    ['one left, none resolved', false, 1, 0, 1, 'Te faltan 1 de 1 sugerencia aplicada por revisar. Todavía no resolviste ninguna.'],
    ['some left, one resolved', false, 3, 1, 2, 'Te faltan 2 de 3 sugerencias aplicadas por revisar. 1 ya resuelta.'],
    ['some left, several resolved, selection', true, 5, 2, 3, 'Sobre selección — Te faltan 3 de 5 sugerencias aplicadas por revisar. 2 ya resueltas.'],
    ['nothing left, one resolved', false, 1, 1, 0, 'Ya no te quedan sugerencias aplicadas por revisar. 1 ya resuelta.'],
    ['nothing left, several resolved', false, 4, 4, 0, 'Ya no te quedan sugerencias aplicadas por revisar. 4 ya resueltas.']
  ]
  for (const [name, isSelection, applied, resolved, remaining, expected] of cases) {
    it(name, () => {
      expect(buildReviewProgressSummary(isSelection, applied, resolved, remaining)).toBe(expected)
    })
  }
})

describe('buildReviewProgressProblems', () => {
  it('is empty when nothing went wrong', () => {
    expect(buildReviewProgressProblems({ notFound: 0, failedOther: 0, chunkErrors: 0 })).toBe('')
  })
  it('names each cause in order', () => {
    expect(buildReviewProgressProblems({ notFound: 1, failedOther: 2, needsAttention: 3, chunkErrors: 4 })).toBe(
      ' 1 no encontrada(s) en el texto. 2 no pudo/pudieron aplicarse. 3 requiere(n) revisión manual. 4 fragmento(s) con error.'
    )
  })
  it('skips the manual-review sentence when the host does not count it', () => {
    expect(buildReviewProgressProblems({ notFound: 0, failedOther: 0, needsAttention: 0, chunkErrors: 1 })).toBe(' 1 fragmento(s) con error.')
  })
})

describe('buildResultsStripCopy', () => {
  const review = 'Revísalos aquí o con el control de cambios de Word.'
  const cases: [string, number, string | undefined, string, string][] = [
    ['one change, no profile', 1, undefined, '1 cambio marcado en tu documento', review],
    ['several changes, pending', 3, 'pending', '3 cambios marcados en tu documento', review + ' Tu perfil de estilo se actualiza en segundo plano.'],
    ['updated', 2, 'updated', '2 cambios marcados en tu documento', review + ' Tu perfil de estilo ya está al día.'],
    ['unchanged', 2, 'unchanged', '2 cambios marcados en tu documento', review + ' Tu perfil de estilo ya está al día.'],
    ['failed profile', 2, 'failed', '2 cambios marcados en tu documento', review]
  ]
  for (const [name, count, profile, title, note] of cases) {
    it(name, () => {
      expect(buildResultsStripCopy(count, profile)).toEqual({ title, note })
    })
  }
})

describe('buildApplyStatusMessage', () => {
  const cases: [string, { success: number; notFound: number; failedOther: number }, boolean, string][] = [
    ['all marked', { success: 3, notFound: 0, failedOther: 0 }, false, '3 sugerencia(s) insertada(s) como Track Changes.'],
    ['all marked, selection', { success: 3, notFound: 0, failedOther: 0 }, true, '3 sugerencia(s) insertada(s) como Track Changes (selección).'],
    ['some not found', { success: 2, notFound: 1, failedOther: 0 }, false, '2 aplicada(s), 1 no encontrada(s).'],
    ['some failed', { success: 2, notFound: 0, failedOther: 3 }, true, '2 aplicada(s), 3 fallida(s) (selección).'],
    ['both kinds of failure', { success: 1, notFound: 2, failedOther: 3 }, false, '1 aplicada(s), 2 no encontrada(s), 3 fallida(s).'],
    ['none marked', { success: 0, notFound: 2, failedOther: 1 }, false, 'Ninguna sugerencia pudo aplicarse al documento actual.']
  ]
  for (const [name, counts, isSelection, expected] of cases) {
    it(name, () => {
      expect(buildApplyStatusMessage(counts, isSelection)).toBe(expected)
    })
  }
})

describe('buildDiscardToastMessage', () => {
  it('uses the singular for one card', () => {
    expect(buildDiscardToastMessage(1)).toBe('1 sugerencia descartada')
  })
  it('uses the plural otherwise', () => {
    expect(buildDiscardToastMessage(4)).toBe('4 sugerencias descartadas')
  })
})
