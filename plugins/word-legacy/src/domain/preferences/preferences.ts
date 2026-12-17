import type { AnalysisProfileId } from '../hubWire/hubWire.types'
import type { SettingsValues, KeyValue, LocalPreferences } from './preferences.types'
import { PROFILES, DEFAULT_PROFILE, ANALYSIS_PROFILE_STORAGE_KEY, APPLY_FAILURE_REPORTING_STORAGE_KEY, WORD_COMMENTS_STORAGE_KEY, SWITCH_ON, SWITCH_OFF } from '@stylistic/core'
import { SAVE_UNAUTHENTICATED_MESSAGE, SAVE_INVALID_MESSAGE, SAVE_NETWORK_MESSAGE, SAVE_FAILED_MESSAGE } from '@stylistic/design'
import { readSwitch } from './preferences.helpers'

/** Trims the instructions; a blank text becomes null, which clears them (SettingsView.helpers). */
export function normalizeInstructions(text: string | null | undefined): string | null {
  const trimmed = (text || '').replace(/^\s+|\s+$/g, '')
  return trimmed.length === 0 ? null : trimmed
}

/** Whether the draft differs from what is saved, in any of the four values. */
export function isSettingsDirty(draft: SettingsValues, saved: SettingsValues): boolean {
  return (
    normalizeInstructions(draft.correctionInstructions) !== normalizeInstructions(saved.correctionInstructions) ||
    draft.profile !== saved.profile ||
    draft.reportApplyFailures !== saved.reportApplyFailures ||
    draft.insertWordComments !== saved.insertWordComments
  )
}

/** The inline text for a failed save: by what the hub answered, or that it did not answer. */
export function saveFailureMessage(error: unknown): string {
  const status = error ? (error as { status?: number }).status : undefined
  if (status === 401) return SAVE_UNAUTHENTICATED_MESSAGE
  if (status === 400) return SAVE_INVALID_MESSAGE
  if (status === undefined && error) return SAVE_NETWORK_MESSAGE
  return SAVE_FAILED_MESSAGE
}

/** The preferences the main add-in keeps in OfficeRuntime.storage, under the same keys and values. */
export function createLocalPreferences(store: KeyValue): LocalPreferences {
  return {
    profile: function () {
      let stored: string | undefined
      try {
        stored = store.get(ANALYSIS_PROFILE_STORAGE_KEY)
      } catch {
        stored = undefined
      }
      for (let i = 0; i < PROFILES.length; i++) {
        if ((PROFILES[i] as { id: AnalysisProfileId }).id === stored) return stored as AnalysisProfileId
      }
      return DEFAULT_PROFILE
    },
    reportApplyFailures: function () {
      return readSwitch(store, APPLY_FAILURE_REPORTING_STORAGE_KEY)
    },
    insertWordComments: function () {
      return readSwitch(store, WORD_COMMENTS_STORAGE_KEY)
    },
    save: function (values) {
      store.set(ANALYSIS_PROFILE_STORAGE_KEY, values.profile)
      store.set(APPLY_FAILURE_REPORTING_STORAGE_KEY, values.reportApplyFailures ? SWITCH_ON : SWITCH_OFF)
      store.set(WORD_COMMENTS_STORAGE_KEY, values.insertWordComments ? SWITCH_ON : SWITCH_OFF)
    }
  }
}