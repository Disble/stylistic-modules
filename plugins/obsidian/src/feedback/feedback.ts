import type { Hub } from '@stylistic/hub-client'
import { detailOf } from '../analysis/analysis.helpers'
import type { SendFeedback } from './feedback.types'

/**
 * Sends the author's accept or reject, with the optional comment and proposal, to the hub without waiting for it.
 * Feedback must never reach the author: a missing hub does nothing and a refusal is only reported to `log`.
 */
export function createFeedback(hubOf: () => Hub | undefined, log: (message: string) => void): SendFeedback {
  return (suggestionId, action, comment, proposal, consulted) => {
    const hub = hubOf()
    if (!hub) return
    const sent = proposal
      ? consulted
        ? hub.feedback(suggestionId, action, comment, proposal, consulted)
        : hub.feedback(suggestionId, action, comment, proposal)
      : consulted
        ? hub.feedback(suggestionId, action, comment, undefined, consulted)
        : hub.feedback(suggestionId, action, comment)
    sent.catch((error) => log(`[Stylistic] Feedback not sent: ${detailOf(error)}`))
  }
}
