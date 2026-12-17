import { describe, expect, it } from 'vitest'
import { DOCUMENT_UUID_SETTINGS_KEY, STYLISTIC_TAG_PREFIX, UUID_PATTERN } from './identity.constants'
import { suggestionTag } from './identity'

describe('identifiers', () => {
  it('stores the document id under one settings key', () => {
    expect(DOCUMENT_UUID_SETTINGS_KEY).toBe('stylistic.document.uuid.v1')
  })

  it('accepts a v1 to v5 UUID in either case and nothing else', () => {
    expect(UUID_PATTERN.test('8f14e45f-ceea-467a-a866-051b5c2b1b1a')).toBe(true)
    expect(UUID_PATTERN.test('8F14E45F-CEEA-467A-A866-051B5C2B1B1A')).toBe(true)
    expect(UUID_PATTERN.test('8f14e45f-ceea-667a-a866-051b5c2b1b1a')).toBe(false)
    expect(UUID_PATTERN.test('8f14e45f-ceea-467a-c866-051b5c2b1b1a')).toBe(false)
    expect(UUID_PATTERN.test(' 8f14e45f-ceea-467a-a866-051b5c2b1b1a')).toBe(false)
  })

  it('tags the control of a suggestion as stylistic:<type>:<id>', () => {
    expect(STYLISTIC_TAG_PREFIX).toBe('stylistic:')
    expect(suggestionTag('track-change', 'abc')).toBe('stylistic:track-change:abc')
    expect(suggestionTag('comment-only', 'abc')).toBe('stylistic:comment-only:abc')
  })
})
