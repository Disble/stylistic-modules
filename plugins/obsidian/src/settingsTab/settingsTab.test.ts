import { describe, expect, it } from 'vitest'
import { SAVE_FAILED_MESSAGE, SAVE_INVALID_MESSAGE, SAVE_NETWORK_MESSAGE, SAVE_UNAUTHENTICATED_MESSAGE } from '@stylistic/design'
import { normalizeInstructions, saveFailureMessage } from './settingsTab.helpers'

describe('saveFailureMessage', () => {
  it('names the failure by what the hub answered, or says it did not answer', () => {
    expect(saveFailureMessage({ status: 401 })).toBe(SAVE_UNAUTHENTICATED_MESSAGE)
    expect(saveFailureMessage({ status: 400 })).toBe(SAVE_INVALID_MESSAGE)
    expect(saveFailureMessage({ status: 500 })).toBe(SAVE_FAILED_MESSAGE)
    expect(saveFailureMessage(new Error('red'))).toBe(SAVE_NETWORK_MESSAGE)
    expect(saveFailureMessage(undefined)).toBe(SAVE_FAILED_MESSAGE)
  })
})

describe('normalizeInstructions', () => {
  it('trims the text and turns a blank one into null', () => {
    expect(normalizeInstructions('  evita gerundios \n')).toBe('evita gerundios')
    expect(normalizeInstructions('  \n')).toBeNull()
  })
})
