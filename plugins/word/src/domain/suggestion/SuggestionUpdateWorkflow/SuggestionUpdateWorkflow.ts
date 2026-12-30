import type { ProposalOrigin, UpdateOutcome } from "@stylistic/core";
import type { Suggestion } from "@stylistic/ui";
import type { ISuggestionUpdatePort, SuggestionMarkReading } from "../../ports";
import { documentProposal, proposalOutputText, proposalText } from "../SuggestionProposal";
import { CONFLICT_UPDATE_MESSAGE } from "./SuggestionUpdateWorkflow.constants";
import type { SuggestionUpdateLedger } from "./SuggestionUpdateWorkflow.types";

/**
 * Changes a pending proposal without resolving it, and rejects resolution when
 * the document mark went back to another known proposal.
 */
export class SuggestionUpdateWorkflow {
  constructor(
    private readonly updatePort: ISuggestionUpdatePort,
    private readonly ledger: SuggestionUpdateLedger
  ) {}

  /** Writes the checkpoint, changes the mark and finishes the entry when Word confirms it. */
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
    const reading = await this.updatePort.readSuggestionMark(target);
    const expected = proposalOutputText(target, from, reading.originalText ?? "");
    if (!reading.present || reading.proposal !== expected) {
      return this.conflict(target, reading, from, [from, text, entry.initialText]);
    }
    const effectiveOrigin: ProposalOrigin =
      entry.origin === "alternative" ? "alternative" : (origin ?? "author");
    await this.ledger.startUpdate(target.id, from, text, effectiveOrigin);
    try {
      await this.updatePort.updatePendingSuggestion(
        target,
        text,
        reading.originalText ?? target.anchor
      );
      await this.ledger.finishUpdate(target.id);
      return { status: "updated" };
    } catch {
      const action = await this.ledger.recoverUpdate(target.id).catch(() => "conflict" as const);
      return { status: action === "finish" ? "updated" : "failed" };
    }
  }

  /** Refuses accept/reject only when an updated card went back to another known proposal. */
  async assertResolutionMatches(suggestion: Suggestion): Promise<void> {
    const entry = await this.ledger.entry(suggestion.id);
    if (!entry?.initialText) {
      return;
    }
    const reading = await this.updatePort.readSuggestionMark(suggestion);
    if (!reading.present) {
      return;
    }
    const found = documentProposal(reading, suggestion);
    if (found === undefined) {
      return;
    }
    const current = proposalText(suggestion);
    const original = reading.originalText ?? "";
    if (found === proposalOutputText(suggestion, current, original)) {
      return;
    }
    const known = [entry.initialText, entry.update?.from, entry.update?.to].filter(
      (value): value is string => value !== undefined && value !== current
    );
    const matched = known.find(
      (value) => proposalOutputText(suggestion, value, original) === found
    );
    if (matched !== undefined) {
      await this.ledger.setProposal(suggestion.id, matched);
      throw new Error(CONFLICT_UPDATE_MESSAGE);
    }
  }

  /** Returns the conflict outcome and adopts a known document proposal on the card. */
  private async conflict(
    target: Suggestion,
    reading: SuggestionMarkReading,
    current: string,
    allowed: Array<string | undefined>
  ): Promise<UpdateOutcome> {
    const found = documentProposal(reading, target);
    const raw = this.matchingRawProposal(target, reading, found, allowed);
    if (raw === undefined) {
      return { status: "conflict" };
    }
    await this.ledger.setProposal(target.id, raw);
    return { status: "conflict", text: raw };
  }

  /** Finds the stored proposal whose applied output is the document's proposal. */
  private matchingRawProposal(
    target: Suggestion,
    reading: SuggestionMarkReading,
    found: string | undefined,
    allowed: Array<string | undefined>
  ): string | undefined {
    if (found === undefined) {
      return undefined;
    }
    const original = reading.originalText ?? "";
    return allowed.find(
      (value): value is string =>
        value !== undefined && proposalOutputText(target, value, original) === found
    );
  }
}
