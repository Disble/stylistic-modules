import { describe, expect, it } from "vitest";
import {
  isOpenReview,
  mergeLedgerEntries,
  reconcileReviewRecord,
  toAppliedReviewRecord,
  toResolutionReviewRecord,
} from "../ReviewLedger.helpers";
import type { LedgerEntry, LedgerReviewRecord } from "../ReviewLedger.types";
import { ReviewLedger } from "../ReviewLedger";
import { REVIEW_LEDGER_SCHEMA_VERSION } from "../ReviewLedger.constants";

/** Builds a ledger entry whose suggestion and review record are the given ones. */
function entry(
  id: string,
  review: LedgerReviewRecord,
  recordedAt = "2026-01-01T00:00:00Z"
): LedgerEntry {
  return {
    suggestion: { id, anchor: "ancla", suggestedText: "texto" },
    review,
    recordedAt,
  } as unknown as LedgerEntry;
}

describe("ReviewLedger helpers", () => {
  it("records a freshly applied suggestion as pending, or as apply-failed with its reason", () => {
    expect(toAppliedReviewRecord(undefined)).toEqual({ kind: "pending" });
    expect(
      toAppliedReviewRecord({
        reason: "not-found",
        message: "No se encontró.",
        locateFailure: { stage: "paragraph" },
      } as never)
    ).toEqual({
      kind: "apply-failed",
      reason: "not-found",
      message: "No se encontró.",
      stage: "paragraph",
    });
    expect(
      toAppliedReviewRecord({ reason: "unexpected-error", message: "Falló." } as never)
    ).toEqual({ kind: "apply-failed", reason: "unexpected-error", message: "Falló." });
  });

  it("derives the review record from the outcome of an Accept or Reject", () => {
    const record = (status: string, errorPhase?: string) =>
      toResolutionReviewRecord({ action: "accept", result: { status, errorPhase } } as never);

    expect(record("accepted")).toEqual({ kind: "resolved", action: "accept" });
    expect(record("identity-lost")).toEqual({ kind: "closed", status: "identity-lost" });
    expect(record("not-found")).toEqual({ kind: "closed", status: "cc-not-found" });
    expect(record("unobservable")).toEqual({ kind: "pending" });
    expect(record("error", "resolve")).toEqual({ kind: "resolution-requested", action: "accept" });
    expect(record("error")).toEqual({ kind: "resolution-requested", action: "accept" });
  });

  it("keeps an error before any mutation pending", () => {
    expect(
      toResolutionReviewRecord({
        action: "reject",
        result: { status: "error", errorPhase: "locate" },
      } as never)
    ).toEqual({ kind: "pending" });
  });

  it("settles a record against Word's content controls", () => {
    const pending = entry("a", { kind: "pending" });
    const requested = entry("b", { kind: "resolution-requested", action: "accept" });
    const closed = entry("c", { kind: "closed", status: "cc-not-found" });

    expect(reconcileReviewRecord(pending, true)).toEqual({ kind: "pending" });
    expect(reconcileReviewRecord(pending, false)).toEqual({
      kind: "closed",
      status: "resolved-outside-stylistic",
    });
    expect(reconcileReviewRecord(requested, true)).toEqual({ kind: "pending" });
    expect(reconcileReviewRecord(requested, false)).toEqual({ kind: "resolved", action: "accept" });
    expect(reconcileReviewRecord(closed, false)).toBe(closed.review);
  });

  it("calls a review open while the author or Word still has to settle it", () => {
    expect(isOpenReview(entry("a", { kind: "pending" }))).toBe(true);
    expect(isOpenReview(entry("a", { kind: "resolution-requested", action: "reject" }))).toBe(true);
    expect(isOpenReview(entry("a", { kind: "resolved", action: "accept" }))).toBe(false);
  });

  it("keeps a closed proposal-conflict review unchanged across a snapshot roundtrip and leaves it closed", () => {
    const closed = entry("pc", { kind: "closed", status: "proposal-conflict" });
    const restored = ReviewLedger.fromSnapshot({
      schemaVersion: REVIEW_LEDGER_SCHEMA_VERSION,
      entries: [closed],
    });
    expect(restored.toSnapshot().entries[0]?.review).toEqual({
      kind: "closed",
      status: "proposal-conflict",
    });
    expect(isOpenReview(closed)).toBe(false);
    expect(reconcileReviewRecord(closed, true)).toBe(closed.review);
  });

  it("merges several ledgers keeping the first copy of each suggestion, oldest first", () => {
    const merged = mergeLedgerEntries([
      [entry("b", { kind: "pending" }, "2026-01-03T00:00:00Z")],
      [
        entry("a", { kind: "pending" }, "2026-01-01T00:00:00Z"),
        entry("b", { kind: "resolved", action: "accept" }, "2026-01-02T00:00:00Z"),
      ],
    ]);

    expect(merged.map((item) => item.suggestion.id)).toEqual(["a", "b"]);
    expect(merged[1]?.review).toEqual({ kind: "pending" });
  });
});
