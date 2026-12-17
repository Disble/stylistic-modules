import { describe, expect, it } from 'vitest'
import { buildFailureHeadline, buildSeverityAriaLabel } from './card.helpers'

describe('buildSeverityAriaLabel', () => {
  it('names the severity', () => {
    expect(buildSeverityAriaLabel('alta')).toBe('Severidad alta')
  })
})

describe('buildFailureHeadline', () => {
  it('says the anchor was not found', () => {
    expect(buildFailureHeadline(true, 'casa')).toBe('No encontrado: "casa"')
  })
  it('says the suggestion could not be applied', () => {
    expect(buildFailureHeadline(false, 'casa')).toBe('No se pudo aplicar: "casa"')
  })
})
