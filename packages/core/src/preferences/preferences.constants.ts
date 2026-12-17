/** The profiles (genres) the hub analyses a text with. */
export type AnalysisProfileId = 'narrativa-literaria' | 'ensayo-academico' | 'periodismo-cultural' | 'general'

/** The profiles the hub offers, in the order and with the labels of the add-ins' selector. */
export const PROFILES: ReadonlyArray<{ id: AnalysisProfileId; label: string }> = [
  { id: 'narrativa-literaria', label: 'Literatura de ficción' },
  { id: 'general', label: 'General' },
  { id: 'ensayo-academico', label: 'Ensayo académico' },
  { id: 'periodismo-cultural', label: 'Periodismo cultural' }
]

/** The profile used until the user picks one. */
export const DEFAULT_PROFILE: AnalysisProfileId = 'narrativa-literaria'

/** The longest correction instructions the hub accepts. */
export const CORRECTION_INSTRUCTIONS_MAX_LENGTH = 4000

/** Where the chosen profile is stored. */
export const ANALYSIS_PROFILE_STORAGE_KEY = 'stylistic.preferences.analysis-profile.v1'

/** Where the apply-failure reporting switch is stored. */
export const APPLY_FAILURE_REPORTING_STORAGE_KEY = 'stylistic.preferences.apply-failure-reporting.v1'

/** Where the Word-comments switch is stored. */
export const WORD_COMMENTS_STORAGE_KEY = 'stylistic.preferences.word-comments.v1'

/** What a switch is stored as when it is on. */
export const SWITCH_ON = 'on'

/** What a switch is stored as when it is off. */
export const SWITCH_OFF = 'off'

/** Both switches (apply-failure reporting and Word comments) are on until the user turns them off. */
export const SWITCH_DEFAULT = true
