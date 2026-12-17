import { describe, expect, it } from 'vitest'
import {
  ANALYSIS_PROFILE_STORAGE_KEY,
  APPLY_FAILURE_REPORTING_STORAGE_KEY,
  CORRECTION_INSTRUCTIONS_MAX_LENGTH,
  DEFAULT_PROFILE,
  PROFILES,
  SWITCH_DEFAULT,
  SWITCH_OFF,
  SWITCH_ON,
  WORD_COMMENTS_STORAGE_KEY
} from './preferences.constants'

describe('preferences constants', () => {
  it('names the three storage keys the hub-facing add-ins share', () => {
    expect(ANALYSIS_PROFILE_STORAGE_KEY).toBe('stylistic.preferences.analysis-profile.v1')
    expect(APPLY_FAILURE_REPORTING_STORAGE_KEY).toBe('stylistic.preferences.apply-failure-reporting.v1')
    expect(WORD_COMMENTS_STORAGE_KEY).toBe('stylistic.preferences.word-comments.v1')
  })

  it('stores a switch as on or off and defaults it to on', () => {
    expect(SWITCH_ON).toBe('on')
    expect(SWITCH_OFF).toBe('off')
    expect(SWITCH_DEFAULT).toBe(true)
  })

  it('limits the correction instructions to 4000 characters', () => {
    expect(CORRECTION_INSTRUCTIONS_MAX_LENGTH).toBe(4000)
  })

  it('offers the four profiles with their labels, the fiction one first and by default', () => {
    expect(PROFILES.map((p) => [p.id, p.label])).toEqual([
      ['narrativa-literaria', 'Literatura de ficción'],
      ['general', 'General'],
      ['ensayo-academico', 'Ensayo académico'],
      ['periodismo-cultural', 'Periodismo cultural']
    ])
    expect(DEFAULT_PROFILE).toBe('narrativa-literaria')
    expect((PROFILES[0] as { id: string }).id).toBe(DEFAULT_PROFILE)
  })
})
