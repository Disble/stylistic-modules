import { REVIEW_CLOSED_MESSAGE, ANALYZE_BUTTON_COPY } from '@stylistic/design'
import {
  beginTaskpaneAnalysisWaiting,
  clearTaskpaneAnalysisError,
  clearTaskpaneAsyncAnalysisSession,
  clearTaskpaneProgress,
  dismissResultsPanelStrip,
  dismissResultsPanelToast,
  getResultsPanelState,
  hideResultsPanel,
  isAnalysisPass,
  recordTaskpaneAnalysisView,
  recordTaskpaneDocumentTitle,
  resetResultsPanelState,
  restoreResultsPanel,
  revealResultsPanel,
  setSelectionPreviewSnapshot,
  stopInquiryPolling,
  setTaskpaneAnalyzeLoading,
  setTaskpaneAsyncAnalysisSnapshot,
  setTaskpaneRestoringReview,
  setTaskpaneReviewClosed,
  showResultsPanelStrip,
  showTaskpaneAnalysisError,
  showTaskpaneStatus,
  startTaskpaneAsyncAnalysisSession,
  syncTaskpaneAsyncAnalysisProgressSession,
  updateTaskpaneProgress
} from '@stylistic/ui'
import type { AnalysisProgressView, ProfileStatus } from '@stylistic/ui'
import { MISSING_TOKEN_MESSAGE } from '../hubAccess/hubAccess.constants'
import { toLedgerEntries } from '../paneCards/paneCards'
import type { SessionState } from '../session/session.types'
import { NOTHING_SEEN } from './paneFeed.constants'
import { failureKeyOf, resultsPlanOf, seenAfter, selectionKeyOf, selectionSnapshotOf, statusTypeOf } from './paneFeed.helpers'
import type { AnalysisReport, PaneFeed, PaneFeedDeps, Seen } from './paneFeed.types'

/** Keeps the shared pane's stores in step with the session of the open note: what the pane shows is always what the session holds. */
export function createPaneFeed({ session, deps, noteTitle }: PaneFeedDeps): PaneFeed {
  let seen: Seen = NOTHING_SEEN
  let isSelection = false
  let profile: ProfileStatus | undefined
  /** The review the open note had when the analysis began: the strip is only for a review the analysis replaced. */
  let reviewBefore: SessionState['review']

  function beginAnalysis(state: SessionState): void {
    isSelection = state.selection !== undefined
    profile = undefined
    reviewBefore = state.review
    clearTaskpaneAnalysisError()
    setTaskpaneReviewClosed(false)
    setTaskpaneAnalyzeLoading(true)
    startTaskpaneAsyncAnalysisSession()
    setTaskpaneAsyncAnalysisSnapshot({ isSelection, activeAnalysisId: null, retryableAnalysisId: null })
    beginTaskpaneAnalysisWaiting()
    const title = noteTitle()
    if (title) recordTaskpaneDocumentTitle(title)
    updateTaskpaneProgress(ANALYZE_BUTTON_COPY.loadingLabel)
    hideResultsPanel()
  }

  function endAnalysis(): void {
    clearTaskpaneAsyncAnalysisSession()
    clearTaskpaneProgress()
    setTaskpaneAnalyzeLoading(false)
  }

  /** Shows the review's cards; the panel is only replaced when it does not already show them. */
  function publishResults(state: SessionState, analysisEnded: boolean): void {
    const panel = getResultsPanelState()
    const plan = resultsPlanOf(state, panel.cards, { ended: analysisEnded, reviewBefore, shownReview: panel.review })
    if (plan.replace === 'restore') restoreResultsPanel(toLedgerEntries(state.review?.cards ?? []), deps, { review: state.review?.documentId })
    if (plan.replace === 'reset') resetResultsPanelState()
    if (plan.hidden) hideResultsPanel()
    else revealResultsPanel()
    if (plan.placed > 0) showResultsPanelStrip(plan.placed, profile)
  }

  function publishFailure(state: SessionState): void {
    const key = failureKeyOf(state.failure)
    if (key === seen.failure) return
    if (state.failure) showTaskpaneAnalysisError(state.failure.message, state.failure.retry === 'query' ? 'retry-query' : 'full-retry')
    else clearTaskpaneAnalysisError()
  }

  function publishMessage(state: SessionState): void {
    const { message } = state
    // The home screen says the review was closed by itself.
    if (message && message !== seen.message && message !== REVIEW_CLOSED_MESSAGE) showTaskpaneStatus(message, statusTypeOf(state))
    if (state.tokenMissing && !seen.tokenMissing && !state.busy) showTaskpaneStatus(MISSING_TOKEN_MESSAGE, 'error')
  }

  function publishSelection(state: SessionState): void {
    if (selectionKeyOf(state.selection) !== seen.selection) setSelectionPreviewSnapshot(selectionSnapshotOf(state.selection))
  }

  function sync(): void {
    const state = session.state()
    publishSelection(state)
    const analysisEnded = seen.busy && !state.busy
    if (state.busy && !seen.busy) beginAnalysis(state)
    if (analysisEnded) endAnalysis()
    if (!state.busy) {
      publishResults(state, analysisEnded)
      publishFailure(state)
      publishMessage(state)
    }
    seen = seenAfter(state, seen)
  }

  return {
    start() {
      setTaskpaneRestoringReview(false)
      sync()
      let queued = false
      let following = true
      // The pane catches up once the action that changed the session has finished: the results panel settles its own
      // card in the same tick, and replacing it in the middle of the action would cancel the undo it offers.
      const unsubscribe = session.subscribe(() => {
        if (queued) return
        queued = true
        queueMicrotask(() => {
          queued = false
          if (following) sync()
        })
      })
      return () => {
        following = false
        unsubscribe()
        stopInquiryPolling()
        dismissResultsPanelToast()
        dismissResultsPanelStrip()
      }
    },
    analysisProgress(report: AnalysisReport) {
      if (!seen.busy) return
      profile = report.profile
      setTaskpaneAsyncAnalysisSnapshot({ isSelection, activeAnalysisId: report.analysisId, retryableAnalysisId: null })
      syncTaskpaneAsyncAnalysisProgressSession()
      const known = report.progress && isAnalysisPass(report.progress.pass) ? { pass: report.progress.pass, section: report.progress.section } : null
      const view: AnalysisProgressView = { progress: known, profile: report.profile }
      recordTaskpaneAnalysisView(view)
    }
  }
}
