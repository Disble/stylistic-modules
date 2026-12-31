import type { ProposalOrigin, UpdateOutcome } from "@stylistic/core";
import type { Suggestion } from "@stylistic/ui";
import type { ISuggestionUpdatePort, SuggestionMarkReading } from "../../ports";
import {
  documentProposal,
  originalMatchesAnchor,
  proposalOutputText,
  proposalText,
} from "../SuggestionProposal";
import { conflictError } from "./SuggestionUpdateWorkflow.helpers";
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
    if (reading.present && !originalMatchesAnchor(target, reading)) {
      return { status: "conflict" };
    }
    const expected = proposalOutputText(target, from, reading.originalText ?? "");
    if (!reading.present || reading.proposal !== expected) {
      return this.conflict(target, reading, from, [from, text, entry.initialText]);
    }
    const effectiveOrigin: ProposalOrigin =
      entry.origin === "alternative" ? "alternative" : (origin ?? "author");
    try {
      await this.ledger.startUpdate(target.id, from, text, effectiveOrigin);
    } catch {
      return { status: "failed" };
    }
    try {
      await this.updatePort.updatePendingSuggestion(
        target,
        text,
        reading.originalText ?? target.anchor
      );
    } catch {
      const action = await this.ledger.recoverUpdate(target.id).catch(() => "conflict" as const);
      return { status: action === "finish" ? "updated" : "failed" };
    }
    try {
      await this.ledger.finishUpdate(target.id);
    } catch {
      return { status: "failed" };
    }
    return { status: "updated" };
  }

  /** Refuses accept/reject when a changed proposal or checkpoint differs from a present mark. */
  async assertResolutionMatches(suggestion: Suggestion): Promise<void> {
    const entry = await this.ledger.entry(suggestion.id);
    if (!entry || (entry.initialText === undefined && !entry.update)) {
      return;
    }
    const reading = await this.updatePort.readSuggestionMark(suggestion);
    if (reading.present && !originalMatchesAnchor(suggestion, reading)) {
      throw conflictError();
    }
    const original = reading.originalText ?? "";
    const current = proposalText(suggestion);
    const currentOutput = proposalOutputText(suggestion, current, original);
    const found = documentProposal(reading, suggestion);
    if (
      reading.present &&
      found === currentOutput &&
      this.checkpointMatches(entry, suggestion, currentOutput, original)
    ) {
      return;
    }
    const matched = this.knownDocumentProposal(
      entry,
      suggestion,
      reading,
      found,
      current,
      original
    );
    if (matched !== undefined) {
      await this.ledger.setProposal(suggestion.id, matched);
      throw conflictError(matched);
    }
    throw conflictError();
  }

  /** Whether a checkpoint still matches the card and document proposal outputs. */
  private checkpointMatches(
    entry: { update?: { from: string; to: string } },
    suggestion: Suggestion,
    currentOutput: string,
    original: string
  ): boolean {
    if (!entry.update) {
      return true;
    }
    return [entry.update.from, entry.update.to]
      .map((value) => proposalOutputText(suggestion, value, original))
      .includes(currentOutput);
  }

  /** Finds the raw known proposal whose applied output is the document's proposal. */
  private knownDocumentProposal(
    entry: { initialText?: string; update?: { from: string; to: string } },
    suggestion: Suggestion,
    reading: SuggestionMarkReading,
    found: string | undefined,
    current: string,
    original: string
  ): string | undefined {
    if (!reading.present || found === undefined) {
      return undefined;
    }
    const known = [entry.initialText, entry.update?.from, entry.update?.to].filter(
      (value): value is string => value !== undefined && value !== current
    );
    return known.find((value) => proposalOutputText(suggestion, value, original) === found);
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
