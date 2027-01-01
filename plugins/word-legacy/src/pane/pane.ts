import { createFlow } from '../flow/flow'
import { createHub, readToken } from '@stylistic/hub-client'
import type { Hub } from '@stylistic/hub-client'
import { createLocalPreferences } from '../domain/preferences/preferences'
import type { Suggestion } from '../domain/suggestion/suggestion.types'
import { addinVersion } from '../version/version'
import { mountApp } from '../ui/app/app'
import { stopAllInquiries } from '../ui/inquiryActions/inquiryActions'
import { apply, documentId, documentTitle, hostInfo, isTrackingOn, listControlTags, loadLedger, preferenceStorage, readDocument, readInquiryDocument, readMark, readSelection, resolveChange, reveal, saveLedger, updateMark, watchSelection } from '../word/word'

/** Starts the pane: builds the ports from Word and the hub client, and mounts the app. */
export function startPane(): void {
  let hub: Hub | undefined
  const prefs = createLocalPreferences(preferenceStorage())
  /** The hub client is built on first use: a pane not opened from the hub has no token and says so then. */
  function getHub(): Hub {
    if (!hub) hub = createHub({ baseUrl: location.protocol + '//' + location.host + '/api/v1', token: readToken(document) })
    return hub
  }

  /** The flow can restore a remembered review without a token: the hub is only reached when a call needs it. */
  const lazyHub: Hub = {
    status: function () { return getHub().status() },
    start: function (documentId, body) { return getHub().start(documentId, body) },
    poll: function (id) { return getHub().poll(id) },
    cancel: function (id) { return getHub().cancel(id) },
    feedback: function (id, action, comment, proposal, consulted) { return getHub().feedback(id, action, comment, proposal, consulted) },
    canInquire: function () {
      return Promise.resolve().then(function () { return getHub().canInquire() }).catch(function () { return false })
    },
    inquiryAvailability: function () {
      return Promise.resolve().then(function () {
        let current: Hub
        try {
          current = getHub()
        } catch {
          return { available: false, progress: false }
        }
        return current.inquiryAvailability ? current.inquiryAvailability() : current.canInquire().then(function (available) {
          return { available: available === true, progress: false }
        })
      })
    },
    inquiryProgress: function (progressId) {
      return Promise.resolve().then(function () {
        const current = getHub()
        return current.inquiryProgress ? current.inquiryProgress(progressId) : { steps: [] }
      })
    },
    inquiryStop: function (progressId) {
      return Promise.resolve().then(function () {
        const current = getHub()
        return current.inquiryStop ? current.inquiryStop(progressId) : Promise.resolve()
      })
    },
    inquire: function (body) { return getHub().inquire(body) },
    preferences: function () { return getHub().preferences() },
    savePreferences: function (text) { return getHub().savePreferences(text) },
    reportApplyFailure: function (body) { return getHub().reportApplyFailure(body) }
  }

  function start(): void {
    const root = document.getElementById('app') as HTMLElement
    const inquiries = {
      canInquire: lazyHub.canInquire,
      inquiryAvailability: lazyHub.inquiryAvailability,
      inquiryProgress: lazyHub.inquiryProgress,
      inquiryStop: lazyHub.inquiryStop,
      inquire: lazyHub.inquire,
      readInquiry: function (_cardId: string, card: Suggestion) { return readInquiryDocument(card) }
    }
    mountApp(root, {
      createFlow: function (onState) {
        return createFlow({
          hub: lazyHub,
          readDocument: readDocument,
          readSelection: readSelection,
          ledger: { load: loadLedger, save: saveLedger, tags: listControlTags },
          settings: function () {
            return { insertWordComments: prefs.insertWordComments(), reportApplyFailures: prefs.reportApplyFailures() }
          },
          diagnostics: function () {
            const host = hostInfo()
            return { addinVersion: addinVersion(), platform: host.platform, version: host.version }
          },
          documentId: documentId,
          documentTitle: documentTitle,
          isTrackingOn: isTrackingOn,
          apply: apply,
          readMark: readMark,
          updateMark: updateMark,
          resolveChange: resolveChange,
          reveal: reveal,
          wait: function (ms) {
            return new Promise<void>(function (resolve) {
              setTimeout(resolve, ms)
            })
          },
          now: function () {
            return new Date()
          },
          onState: onState
        })
      },
      hub: getHub,
      inquiries: inquiries,
      prefs: prefs,
      documentTitle: documentTitle,
      watchSelection: watchSelection
    })
  }
  const teardown = function () { stopAllInquiries() }
  window.addEventListener('pagehide', teardown)
  window.addEventListener('beforeunload', teardown)
  window.addEventListener('unload', teardown)
  start()
}
