import { describe, expect, it } from 'vitest'
import { buildSelectionPreviewLabel } from './hero.helpers'

describe('buildSelectionPreviewLabel', () => {
  it('counts the characters of the selection', () => {
    expect(buildSelectionPreviewLabel(12)).toBe('Selección activa · 12 caracteres')
  })
})
