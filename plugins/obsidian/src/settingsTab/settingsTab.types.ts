import type { AnalysisProfileId } from '@stylistic/core'
import type { Hub } from '@stylistic/hub-client'
import type { Store } from '../store/store.types'

/** What the settings tab needs of the plugin. */
export interface SettingsHost {
  store: Pick<Store, 'saveProfile' | 'loadReportFailures' | 'saveReportFailures'>
  profile(): AnalysisProfileId
  setProfile(profile: AnalysisProfileId): void
  /** The hub client, or undefined while there is no token. */
  hub(): Hub | undefined
}
