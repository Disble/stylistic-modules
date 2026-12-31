import type { ProposalOrigin } from "@stylistic/core";
import type { LedgerEntry } from "@stylistic/ui";
import type { SuggestionUpdateRecoveryAction } from "../../ports";

/** Ledger operations the proposal update workflow depends on. */
export interface SuggestionUpdateLedger {
  /** Reads the stored entry of one suggestion, or undefined when absent. */
  entry(suggestionId: string): Promise<LedgerEntry | undefined>;
  /** Writes the checkpoint and first-change fields before the document changes. */
  startUpdate(
    suggestionId: string,
    from: string,
    to: string,
    origin: ProposalOrigin
  ): Promise<void>;
  /** Clears the checkpoint once the document shows the new proposal. */
  finishUpdate(suggestionId: string): Promise<void>;
  /** Clears the checkpoint once the document kept the previous proposal. */
  undoUpdate(suggestionId: string): Promise<void>;
  /** Shows a known document proposal on the entry without changing the document. */
  setProposal(suggestionId: string, text: string): Promise<void>;
  /** Recovers one interrupted update from the document state. */
  recoverUpdate(suggestionId: string): Promise<SuggestionUpdateRecoveryAction>;
}

/** Error shape the shared taskpane reads to synchronize a visible card on refusal. */
export type SuggestionConflictError = Error & { status: "conflict"; text?: string };
