import { setTaskpaneReportApplyFailures, setTaskpaneSelectedGenero, UserCorrectionPreferencesError } from '@stylistic/ui'
import type { Hub } from '@stylistic/hub-client'
import { preferencesErrorOf, resolutionOf } from './paneActions.helpers'
import type { PaneActions, PaneActionsDeps } from './paneActions.types'

/** What the plugin does when the author uses the shared pane: every effect on the note and the hub goes through the session, the store and the hub client the plugin already has. */
export function createPaneActions({ session, hub, store, profile, setProfile }: PaneActionsDeps): PaneActions {
  const cardOf = (id: string) => session.state().review?.cards.find((card) => card.id === id)
  const hubOrRefuse = (): Hub => {
    const found = hub()
    if (!found) throw new UserCorrectionPreferencesError('unauthenticated')
    return found
  }

  return {
    deps: {
      navigateToText: async (target) => (session.reveal(target.id), { status: 'navigated' }),
      acceptSuggestion: async (target, comment) => (await session.accept(target.id, comment), resolutionOf(cardOf(target.id), 'accept')),
      rejectSuggestion: async (target, comment) => (await session.reject(target.id, comment), resolutionOf(cardOf(target.id), 'reject')),
      discardSuggestions: async (ids) => (await session.discard(ids), []),
      reinstateSuggestions: () => session.undoDiscard(),
      inquiries: {
        canInquire: async () => (await hub()?.canInquire()) ?? false,
        inquire: async (request) => hubOrRefuse().inquire(request),
        cardOf,
        openExternal: (url) => {
          window.open(url, '_blank', 'noopener,noreferrer')
        }
      }
    },
    app: {
      onAnalyze: () => session.analyse(),
      onRetryAnalysis: () => session.retry(),
      onRetryAnalysisQuery: () => session.retry(),
      onCancelAnalysis: () => session.cancel(),
      loadPreferences: async () => hubOrRefuse().preferences().catch((error) => Promise.reject(preferencesErrorOf(error))),
      async savePreferences(draft) {
        const kept = await hubOrRefuse().savePreferences(draft.correctionInstructions).catch((error) => Promise.reject(preferencesErrorOf(error)))
        setProfile(draft.analysisProfile)
        await Promise.all([store.saveProfile(draft.analysisProfile), store.saveReportFailures(draft.reportApplyFailures)])
        setTaskpaneSelectedGenero(draft.analysisProfile)
        setTaskpaneReportApplyFailures(draft.reportApplyFailures)
        return kept
      },
      onHasPendingReviewMemory: async () => (session.state().review?.cards ?? []).some((card) => card.status === 'pending'),
      onClearReviewMemory: async () => (await session.closeReview(), true)
    },
    async hydrate() {
      setTaskpaneSelectedGenero(profile())
      setTaskpaneReportApplyFailures(await store.loadReportFailures())
    }
  }
}
