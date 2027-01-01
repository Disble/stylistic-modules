import type { ProposalOrigin } from "@stylistic/core";
import type { LedgerEntry } from "@stylistic/ui";

/** Ledger operations the proposal update workflow depends on. */
export interface SuggestionUpdateLedger {
  /** Reads the stored entry of one suggestion, or undefined when absent or blocked. */
  entry(suggestionId: string): Promise<LedgerEntry | undefined>;
  /** Records the new proposal and its first-change origin after the host write succeeds. */
  saveProposal(
    suggestionId: string,
    from: string,
    to: string,
    origin: ProposalOrigin
  ): Promise<void>;
}
