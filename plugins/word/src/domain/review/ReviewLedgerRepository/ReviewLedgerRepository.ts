/* global console */

/**
 * Review Ledger Repository — the single writer of the document's review ledger.
 *
 * - Reads the stored ledger once, before the first operation, so a write never
 *   replaces a ledger it has not seen.
 * - Applies operations one at a time, in call order.
 * - Never overwrites a ledger it cannot understand (another schema version or
 *   unparseable content); only `clear()` removes it. A failed read skips the
 *   operation and is retried by the next one.
 * - Is best effort: failures are logged and never reach the review workflow;
 *   every operation resolves, with a neutral result when it could not run.
 *
 * @module ReviewLedgerRepository
 */

import type { ProposalOrigin, UpdateCheckpoint } from "@stylistic/core";
import { decideRecovery } from "@stylistic/core";
import type {
  IPendingArtifactsPort,
  IReviewLedgerPort,
  ISuggestionUpdatePort,
  SuggestionUpdateRecoveryAction,
} from "../../ports";
import { ReviewLedger } from "@stylistic/ui";
import type {
  DiscardedLedgerEntry,
  LedgerEntry,
  RecordedAnalysis,
  RecordedResolution,
  RecordedResolutionRequest,
  Suggestion,
} from "@stylistic/ui";
import { recoveryFound } from "../../suggestion/SuggestionProposal";
import type {
  ReviewLedgerRepositoryState,
  ReviewLedgerRestoreResult,
} from "./ReviewLedgerRepository.types";

/** Single, ordered writer of the review ledger stored in the document. */
export class ReviewLedgerRepository {
  private state: ReviewLedgerRepositoryState | undefined;
  private tail: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly ledgerPort: IReviewLedgerPort,
    private readonly artifactsPort: IPendingArtifactsPort,
    private readonly suggestionUpdatePort?: ISuggestionUpdatePort
  ) {}

  /** Reads the ledger and settles it against Word, writing it back when Word disagreed. */
  restore(): Promise<ReviewLedgerRestoreResult> {
    const failed: ReviewLedgerRestoreResult = { status: "unavailable", reason: "reconcile-failed" };
    return this.enqueue(failed, async (): Promise<ReviewLedgerRestoreResult> => {
      const state = await this.loaded();
      if (state.status === "blocked") {
        return { status: "unavailable", reason: state.reason };
      }
      const recovered = await this.recoverPendingUpdates(state.ledger);
      let idsPresentInWord: ReadonlySet<string>;
      try {
        idsPresentInWord = await this.artifactsPort.getPendingSuggestionIds();
      } catch (error) {
        console.error("[ReviewLedger] Could not read pending artifacts from Word.", error);
        return failed;
      }
      const reconciled = recovered.ledger.reconcile(idsPresentInWord);
      if (recovered.changed || reconciled.changed) {
        await this.persist(reconciled.ledger);
      }
      return {
        status: "restored",
        ledger: reconciled.ledger,
        ...(recovered.conflicts > 0 ? { recoveryConflicts: recovered.conflicts } : {}),
      };
    });
  }

  /** Reads the stored entry of one suggestion, or undefined when absent. */
  entry(suggestionId: string): Promise<LedgerEntry | undefined> {
    return this.enqueue<LedgerEntry | undefined>(undefined, async () => {
      const state = await this.loaded();
      if (state.status !== "ready") {
        return undefined;
      }
      return state.ledger.entries.find((entry) => entry.suggestion.id === suggestionId);
    });
  }

  /** Writes the update checkpoint and first-change fields before the document changes. */
  startUpdate(
    suggestionId: string,
    from: string,
    to: string,
    origin: ProposalOrigin
  ): Promise<void> {
    return this.updateMutation((ledger) => ledger.startUpdate(suggestionId, from, to, origin));
  }

  /** Clears the checkpoint once the document shows the new proposal. */
  finishUpdate(suggestionId: string): Promise<void> {
    return this.updateMutation((ledger) => ledger.finishUpdate(suggestionId));
  }

  /** Clears the checkpoint once the document kept the previous proposal. */
  undoUpdate(suggestionId: string): Promise<void> {
    return this.updateMutation((ledger) => ledger.undoUpdate(suggestionId));
  }

  /** Shows a known document proposal on one entry without changing the document. */
  setProposal(suggestionId: string, text: string): Promise<void> {
    return this.mutate((ledger) => this.withProposal(ledger, suggestionId, text));
  }

  /** Recovers one interrupted update from the document state and persists the result. */
  recoverUpdate(suggestionId: string): Promise<SuggestionUpdateRecoveryAction> {
    return this.exclusive(async () => {
      const state = await this.loaded();
      if (state.status !== "ready" || !this.suggestionUpdatePort) {
        return "none";
      }
      const entry = state.ledger.entries.find(
        (candidate) => candidate.suggestion.id === suggestionId
      );
      if (!entry?.update) {
        return "none";
      }
      const recovered = await this.recoverOne(state.ledger, entry.suggestion, entry.update);
      await this.commit(recovered.ledger);
      return recovered.action;
    });
  }

  /** Recovers every checkpoint entry before reconcile would treat a missing mark as resolved outside. */
  private async recoverPendingUpdates(
    ledger: ReviewLedger
  ): Promise<{ ledger: ReviewLedger; changed: boolean; conflicts: number }> {
    if (!this.suggestionUpdatePort) {
      return { ledger, changed: false, conflicts: 0 };
    }
    let current = ledger;
    let changed = false;
    let conflicts = 0;
    for (const entry of ledger.entries) {
      if (!entry.update) {
        continue;
      }
      const recovered = await this.recoverOne(current, entry.suggestion, entry.update);
      current = recovered.ledger;
      changed = true;
      if (recovered.action === "conflict") {
        conflicts += 1;
      }
    }
    return { ledger: current, changed, conflicts };
  }

  /** Applies the S3 recovery decision for one checkpoint entry. */
  private async recoverOne(
    ledger: ReviewLedger,
    suggestion: Suggestion,
    checkpoint: UpdateCheckpoint
  ): Promise<{ ledger: ReviewLedger; action: SuggestionUpdateRecoveryAction }> {
    const port = this.suggestionUpdatePort as ISuggestionUpdatePort;
    try {
      const reading = await port.readSuggestionMark(suggestion);
      const action = decideRecovery(checkpoint, recoveryFound(reading));
      if (action === "finish") {
        await this.cleanupOperationSafely(port, suggestion);
        return { ledger: ledger.finishUpdate(suggestion.id), action };
      }
      if (action === "undo") {
        await this.cleanupOperationSafely(port, suggestion);
        return { ledger: ledger.undoUpdate(suggestion.id), action };
      }
      if (action === "put-back") {
        const restored = await port
          .putBackPendingSuggestion(
            suggestion,
            checkpoint.from,
            reading.originalText ?? suggestion.anchor
          )
          .catch(() => false);
        if (restored) {
          await this.cleanupOperationSafely(port, suggestion);
          return { ledger: ledger.undoUpdate(suggestion.id), action };
        }
      }
    } catch (error) {
      console.warn("[ReviewLedger] Could not read the suggestion mark during recovery.", error);
    }
    console.warn(
      `[ReviewLedger] Update checkpoint for suggestion "${suggestion.id}" conflicts with the document.`
    );
    return {
      ledger: this.closeRecoveryConflict(ledger, suggestion.id),
      action: "conflict",
    };
  }

  /** Removes the operation control, never failing the recovery because of it. */
  private async cleanupOperationSafely(
    port: ISuggestionUpdatePort,
    suggestion: Suggestion
  ): Promise<void> {
    try {
      await port.cleanupSuggestionUpdateOperation(suggestion);
    } catch (error) {
      console.warn("[ReviewLedger] Could not clean up the update operation control.", error);
    }
  }

  /** Replaces one entry's proposal and clears initial fields when the initial one returns. */
  private withProposal(ledger: ReviewLedger, suggestionId: string, text: string): ReviewLedger {
    const snapshot = ledger.toSnapshot();
    let changed = false;
    const entries = snapshot.entries.map((entry) => {
      if (entry.suggestion.id !== suggestionId) {
        return entry;
      }
      const next: LedgerEntry = {
        ...entry,
        suggestion: { ...entry.suggestion, suggestedText: text },
      };
      if (next.initialText !== undefined && next.initialText === text) {
        delete next.initialText;
        delete next.origin;
      }
      if (JSON.stringify(next) === JSON.stringify(entry)) {
        return entry;
      }
      changed = true;
      return next;
    });
    return changed ? ReviewLedger.fromSnapshot({ ...snapshot, entries }) : ledger;
  }

  /** Closes one entry whose interrupted update conflicts with the document. */
  private closeRecoveryConflict(ledger: ReviewLedger, suggestionId: string): ReviewLedger {
    const snapshot = ledger.toSnapshot();
    const entries = snapshot.entries.map((entry) => {
      if (entry.suggestion.id !== suggestionId) {
        return entry;
      }
      const next: LedgerEntry = {
        ...entry,
        review: { kind: "closed", status: "proposal-conflict" },
      };
      delete next.update;
      return next;
    });
    return ReviewLedger.fromSnapshot({ ...snapshot, entries });
  }

  /**
   * Records a completed analysis as applied to Word and resolves with the
   * resulting ledger (earlier open entries included), or `null` when the stored
   * ledger is blocked and nothing was recorded.
   */
  recordAnalysis(analysis: RecordedAnalysis): Promise<ReviewLedger | null> {
    return this.enqueue(null, async () => {
      const state = await this.loaded();
      if (state.status === "blocked") {
        console.warn(`[ReviewLedger] Not recording: stored ledger is ${state.reason}.`);
        return null;
      }
      const next = state.ledger.recordAnalysis(analysis);
      await this.persist(next);
      return next;
    });
  }

  /** Records the author's click before Word is asked to resolve it. */
  recordResolutionRequest(request: RecordedResolutionRequest): Promise<void> {
    return this.mutate((ledger) => ledger.recordResolutionRequest(request));
  }

  /** Records the outcome of an Accept/Reject attempt. */
  recordResolution(resolution: RecordedResolution): Promise<void> {
    return this.mutate((ledger) => ledger.recordResolution(resolution));
  }

  /** Records once that a question about one suggestion was answered. */
  recordConsulted(suggestionId: string): Promise<void> {
    return this.mutate((ledger: ReviewLedger) => ledger.markConsulted(suggestionId));
  }

  /**
   * Removes the not-applied entries the author discarded and resolves with what
   * was removed (empty when nothing was discardable or the ledger is blocked).
   */
  discard(suggestionIds: readonly string[]): Promise<readonly DiscardedLedgerEntry[]> {
    return this.enqueue<readonly DiscardedLedgerEntry[]>([], async () => {
      const state = await this.loaded();
      if (state.status === "blocked") {
        console.warn(`[ReviewLedger] Not recording: stored ledger is ${state.reason}.`);
        return [];
      }
      const { ledger, discarded } = state.ledger.discard(suggestionIds);
      if (discarded.length > 0) {
        await this.persist(ledger);
      }
      return discarded;
    });
  }

  /** Puts back entries removed by `discard`, unchanged, when the author undoes it. */
  reinstate(discarded: readonly DiscardedLedgerEntry[]): Promise<void> {
    return this.mutate((ledger) => ledger.reinstate(discarded));
  }

  /** Whether any recorded suggestion still waits for the author. */
  hasPendingSuggestions(): Promise<boolean> {
    return this.enqueue(false, async () => {
      const state = await this.loaded();
      return state.status === "ready" && state.ledger.hasPendingSuggestions();
    });
  }

  /** Removes the stored ledger and starts an empty one. Returns whether it was removed. */
  clear(): Promise<boolean> {
    return this.enqueue(false, async () => {
      try {
        await this.ledgerPort.clear();
      } catch (error) {
        console.error("[ReviewLedger] Could not remove the review memory.", error);
        return false;
      }
      this.state = { status: "ready", ledger: ReviewLedger.empty() };
      return true;
    });
  }

  private updateMutation(change: (ledger: ReviewLedger) => ReviewLedger): Promise<void> {
    return this.exclusive(async () => {
      const state = await this.loaded();
      if (state.status === "blocked") {
        console.warn(`[ReviewLedger] Not recording: stored ledger is ${state.reason}.`);
        throw new Error(`Review ledger unavailable: ${state.reason}`);
      }
      const next = change(state.ledger);
      if (next !== state.ledger) {
        await this.commit(next);
      }
    });
  }

  private async commit(ledger: ReviewLedger): Promise<void> {
    try {
      await this.ledgerPort.save(ledger.toSnapshot());
    } catch (error) {
      console.error("[ReviewLedger] Could not save the review memory.", error);
      throw error;
    }
    this.state = { status: "ready", ledger };
  }

  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = this.tail.then(task);
    this.tail = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  private mutate(change: (ledger: ReviewLedger) => ReviewLedger): Promise<void> {
    return this.enqueue(undefined, async () => {
      const state = await this.loaded();
      if (state.status === "blocked") {
        console.warn(`[ReviewLedger] Not recording: stored ledger is ${state.reason}.`);
        return;
      }
      const next = change(state.ledger);
      if (next !== state.ledger) {
        await this.persist(next);
      }
    });
  }

  private async persist(ledger: ReviewLedger): Promise<void> {
    this.state = { status: "ready", ledger };
    try {
      await this.ledgerPort.save(ledger.toSnapshot());
    } catch (error) {
      console.error("[ReviewLedger] Could not save the review memory.", error);
    }
  }

  private async loaded(): Promise<ReviewLedgerRepositoryState> {
    if (this.state) {
      return this.state;
    }
    try {
      const stored = await this.ledgerPort.load();
      if (stored.status === "loaded") {
        this.state = { status: "ready", ledger: ReviewLedger.fromSnapshot(stored.snapshot) };
      } else if (stored.status === "absent") {
        this.state = { status: "ready", ledger: ReviewLedger.empty() };
      } else {
        this.state = { status: "blocked", reason: stored.status };
      }
    } catch (error) {
      // Not cached: a transient host error must not disable the memory for the session.
      console.error("[ReviewLedger] Could not read the review memory.", error);
      return { status: "blocked", reason: "load-failed" };
    }
    return this.state;
  }

  /** Runs the task after every earlier one; an unexpected throw resolves with `fallback`. */
  private enqueue<T>(fallback: T, task: () => Promise<T>): Promise<T> {
    const run = this.tail.then(task).catch((error: unknown) => {
      console.error("[ReviewLedger] Unexpected review memory failure.", error);
      return fallback;
    });
    this.tail = run;
    return run;
  }
}
