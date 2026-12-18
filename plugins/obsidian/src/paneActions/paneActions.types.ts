import type { AnalysisProfileId } from '@stylistic/core'
import type { Hub } from '@stylistic/hub-client'
import type { AppProps, ResultsPanelDeps } from '@stylistic/ui'
import type { Session } from '../session/session.types'
import type { Store } from '../store/store.types'

/** What the actions take from the plugin. */
export interface PaneActionsDeps {
  session: Session
  /** The hub client, or undefined while there is no token. */
  hub(): Hub | undefined
  store: Pick<Store, 'saveProfile' | 'loadReportFailures' | 'saveReportFailures'>
  profile(): AnalysisProfileId
  setProfile(profile: AnalysisProfileId): void
}

/** The parts of the shared pane the plugin answers. */
type PaneAppProps = Pick<
  AppProps,
  'onAnalyze' | 'onRetryAnalysis' | 'onCancelAnalysis' | 'onRetryAnalysisQuery' | 'loadPreferences' | 'savePreferences' | 'onHasPendingReviewMemory' | 'onClearReviewMemory'
>

/** What the plugin does for each action of the shared pane. */
export interface PaneActions {
  /** What the results panel does for each click on a card. */
  deps: ResultsPanelDeps
  /** What the pane's buttons and its settings page do. */
  app: PaneAppProps
  /** Puts the stored profile and failure-reporting choice where the settings page reads them. */
  hydrate(): Promise<void>
}
