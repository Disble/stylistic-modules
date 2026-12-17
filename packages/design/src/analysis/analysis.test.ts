import { describe, expect, it } from 'vitest'
import { buildCancelFailedMessage, buildPollFailedMessage, buildRetryFailedMessage, buildStartFailedMessage, describeChunkFailure, describeNoSuggestionsReason } from './analysis.helpers'

describe('describeChunkFailure', () => {
  it('gives the bare cause when there is one chunk', () => {
    expect(describeChunkFailure(1, 'boom', 1)).toBe('boom')
  })
  it('prefixes the position when there are several chunks', () => {
    expect(describeChunkFailure(2, 'boom', 3)).toBe('Fragmento 2: boom')
  })
})

describe('describeNoSuggestionsReason', () => {
  it('says nothing was found when no chunk failed', () => {
    expect(describeNoSuggestionsReason([])).toBe('No se encontraron sugerencias editoriales.')
  })
  it('lists the failures', () => {
    expect(describeNoSuggestionsReason(['a', 'b'])).toBe('El análisis falló: a · b')
  })
})

describe('failure messages', () => {
  it('start', () => {
    expect(buildStartFailedMessage('x')).toBe('No se pudo iniciar el análisis: x')
  })
  it('cancel', () => {
    expect(buildCancelFailedMessage('x')).toBe('No se pudo cancelar el análisis: x')
  })
  it('poll', () => {
    expect(buildPollFailedMessage('x')).toBe('La consulta del análisis falló localmente: x. Reintentá la consulta.')
  })
  it('keeps a hub message as written, even one that looks like a replacement pattern', () => {
    expect(buildPollFailedMessage('$&')).toBe('La consulta del análisis falló localmente: $&. Reintentá la consulta.')
    expect(buildRetryFailedMessage('$&')).toBe('La consulta volvió a fallar localmente: $&. Puedes reintentar otra vez.')
  })
  it('retry', () => {
    expect(buildRetryFailedMessage('x')).toBe('La consulta volvió a fallar localmente: x. Puedes reintentar otra vez.')
  })
})
