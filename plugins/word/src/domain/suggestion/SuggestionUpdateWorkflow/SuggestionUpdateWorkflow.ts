/* global console */

import type { ProposalOrigin, UpdateOutcome } from "@stylistic/core";
import type { Suggestion } from "@stylistic/ui";
import type { ISuggestionUpdatePort } from "../../ports";
import { proposalText } from "../SuggestionProposal";
import { safeUpdateFailure } from "./SuggestionUpdateWorkflow.helpers";
import type { SuggestionUpdateLedger } from "./SuggestionUpdateWorkflow.types";

/** Changes a pending proposal without resolving it. */
export class SuggestionUpdateWorkflow {
  constructor(
    private readonly updatePort: ISuggestionUpdatePort,
    private readonly ledger: SuggestionUpdateLedger
  ) {}

  /** Writes the mark once after checking the ledger, then records the successful edit. */
  async updateSuggestion(
    target: Suggestion,
    text: string,
    origin?: ProposalOrigin
  ): Promise<UpdateOutcome> {
    if (target.type === "comment-only") {
      return { status: "failed" };
    }
    const from = proposalText(target);
    if (from === text) {
      return { status: "updated" };
    }
    const entry = await this.ledger.entry(target.id);
    if (!entry) {
      return { status: "failed" };
    }
    const effectiveOrigin: ProposalOrigin =
      entry.origin === "alternative" ? "alternative" : (origin ?? "author");
    try {
      await this.updatePort.updatePendingSuggestion(target, text);
    } catch (error) {
      console.error(
        "[SuggestionUpdateWorkflow] Proposal update failed.",
        safeUpdateFailure(error, target.id)
      );
      return { status: "failed" };
    }
    await this.ledger.saveProposal(target.id, from, text, effectiveOrigin).catch(() => undefined);
    return { status: "updated" };
  }
}
