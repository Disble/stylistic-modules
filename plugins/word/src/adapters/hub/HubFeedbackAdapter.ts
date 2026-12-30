/* global console */

/**
 * Hub Feedback Adapter — implements `IFeedbackPort` against Stylistic Hub API v1.
 *
 * Posts `{ suggestionId, action, comment? }` to `POST /feedback`; the hub
 * already knows the suggestion by its id and learns from it in the background.
 * Fire-and-forget: every failure is logged and swallowed, because feedback
 * must never surface to the user.
 *
 * @module HubFeedbackAdapter
 */

import type { Hub } from "@stylistic/hub-client";
import type { IFeedbackPort } from "../../domain/ports";
import type { FeedbackPayload } from "@stylistic/ui";
import type { FeedbackProposal } from "../../domain/suggestion/SuggestionResolutionWorkflow";
import { readHubErrorDetail } from "./HubErrorParser.helpers";

/** Sends non-blocking feedback about resolved suggestions to the hub. */
export class HubFeedbackAdapter implements IFeedbackPort {
  constructor(private readonly hub: Hub) {}

  /** Sends one feedback event. Never throws. */
  async sendFeedback(payload: FeedbackPayload): Promise<void> {
    try {
      const proposal = (payload as FeedbackPayload & { proposal?: FeedbackProposal }).proposal;
      if (proposal) {
        await this.hub.feedback(payload.suggestionId, payload.action, payload.comment, proposal);
      } else {
        await this.hub.feedback(payload.suggestionId, payload.action, payload.comment);
      }
    } catch (error) {
      console.error(`[HubFeedbackAdapter] Feedback not sent: ${readHubErrorDetail(error)}`);
    }
  }
}
