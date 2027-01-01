import type { AskInquiry, InquiryAvailability } from "@stylistic/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { LedgerEntry } from "../../domain/review/ReviewLedger";
import {
  editResultsPanelInquiry,
  getResultsPanelState,
  openResultsPanelInquiry,
  refreshResultsPanelInquiries,
  resetResultsPanelState,
  restoreResultsPanel,
  sendResultsPanelInquiry,
} from "./ResultsPanelStore";
import { stopInquiryPolling } from "./ResultsPanelStore.inquiry.helpers";
import type { ResultsPanelDeps } from "../SuggestionCardRenderer";
import { makeSuggestion } from "../__tests__/TaskpaneTestHelper";

/** Builds a pending ledger entry for one invented suggestion. */
function entry(id: string): LedgerEntry {
  return {
    analysisId: "analysis-1",
    recordedAt: "2026-12-09T10:00:00.000Z",
    isSelection: false,
    suggestion: makeSuggestion({ id }),
    review: { kind: "pending" },
  };
}

/** Builds panel dependencies whose availability answers the test controls. */
function makeDeps(
  inquiryAvailability: () => Promise<InquiryAvailability>,
  inquire = vi.fn<AskInquiry>().mockResolvedValue({ threadId: "t1", answer: "Porque sí." })
) {
  return {
    deps: {
      inquiries: { canInquire: vi.fn().mockResolvedValue(true), inquire, inquiryAvailability },
    } as unknown as ResultsPanelDeps,
    inquire,
  };
}

describe("asking the hub again when it has no answer", () => {
  afterEach(() => {
    resetResultsPanelState();
    vi.useRealTimers();
  });

  it("asks every five seconds after refused connections until the hub answers yes", async () => {
    vi.useFakeTimers();
    const availability = vi
      .fn<() => Promise<InquiryAvailability>>()
      .mockRejectedValueOnce(new Error("refused"))
      .mockRejectedValueOnce(new Error("refused"))
      .mockResolvedValue({ available: true, progress: false });
    const { deps } = makeDeps(availability);

    restoreResultsPanel([entry("a")], deps);
    await vi.advanceTimersByTimeAsync(0);
    expect(availability).toHaveBeenCalledTimes(1);
    expect(getResultsPanelState().canInquire).toBe(false);
    expect(vi.getTimerCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(4999);
    expect(availability).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(availability).toHaveBeenCalledTimes(2);
    expect(getResultsPanelState().canInquire).toBe(false);

    await vi.advanceTimersByTimeAsync(5000);
    expect(availability).toHaveBeenCalledTimes(3);
    expect(getResultsPanelState().canInquire).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops after a final denial and leaves no timer", async () => {
    vi.useFakeTimers();
    const availability = vi
      .fn<() => Promise<InquiryAvailability>>()
      .mockResolvedValue({ available: false, progress: false });
    const { deps } = makeDeps(availability);

    restoreResultsPanel([entry("a")], deps);
    await vi.advanceTimersByTimeAsync(0);
    expect(availability).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);

    await vi.advanceTimersByTimeAsync(20000);
    expect(availability).toHaveBeenCalledTimes(1);
    expect(getResultsPanelState().canInquire).toBe(false);
  });

  it("replaces the chain when a new check starts", async () => {
    vi.useFakeTimers();
    const availability = vi
      .fn<() => Promise<InquiryAvailability>>()
      .mockRejectedValueOnce(new Error("refused"))
      .mockResolvedValueOnce({ available: true, progress: false });
    const { deps } = makeDeps(availability);

    restoreResultsPanel([entry("a")], deps);
    await vi.advanceTimersByTimeAsync(0);
    expect(availability).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(1);

    refreshResultsPanelInquiries();
    await vi.advanceTimersByTimeAsync(0);
    expect(availability).toHaveBeenCalledTimes(2);
    expect(getResultsPanelState().canInquire).toBe(true);
    expect(vi.getTimerCount()).toBe(0);

    await vi.advanceTimersByTimeAsync(20000);
    expect(availability).toHaveBeenCalledTimes(2);
  });

  it("replaces the chain when another review arrives during the wait", async () => {
    vi.useFakeTimers();
    const availability = vi
      .fn<() => Promise<InquiryAvailability>>()
      .mockRejectedValueOnce(new Error("refused"))
      .mockResolvedValueOnce({ available: true, progress: false });
    const { deps } = makeDeps(availability);

    restoreResultsPanel([entry("a")], deps, { review: "doc-1" });
    await vi.advanceTimersByTimeAsync(0);
    expect(availability).toHaveBeenCalledTimes(1);

    restoreResultsPanel([entry("a")], deps, { review: "doc-2" });
    await vi.advanceTimersByTimeAsync(0);
    expect(availability).toHaveBeenCalledTimes(2);
    expect(getResultsPanelState().canInquire).toBe(true);
    await vi.advanceTimersByTimeAsync(20000);
    expect(availability).toHaveBeenCalledTimes(2);
  });

  it("leaves no timer when the pane unloads or there is no review", async () => {
    vi.useFakeTimers();
    const availability = vi
      .fn<() => Promise<InquiryAvailability>>()
      .mockRejectedValue(new Error("refused"));
    const { deps } = makeDeps(availability);

    restoreResultsPanel([entry("a")], deps);
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(1);
    stopInquiryPolling();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(20000);
    expect(availability).toHaveBeenCalledTimes(1);

    restoreResultsPanel([], deps);
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(20000);
    expect(availability).toHaveBeenCalledTimes(2);
  });

  it("keeps the draft and the open conversation while the hub is gone, and sends nothing until access returns", async () => {
    vi.useFakeTimers();
    const inquire = vi.fn<AskInquiry>().mockResolvedValue({ threadId: "t1", answer: "Porque sí." });
    const availability = vi
      .fn<() => Promise<InquiryAvailability>>()
      .mockResolvedValueOnce({ available: true, progress: false })
      .mockRejectedValueOnce(new Error("refused"))
      .mockResolvedValueOnce({ available: true, progress: false });
    const { deps } = makeDeps(availability, inquire);

    restoreResultsPanel([entry("a")], deps);
    await vi.advanceTimersByTimeAsync(0);
    openResultsPanelInquiry("a");
    editResultsPanelInquiry("¿Por qué?");
    expect(getResultsPanelState().inquiry).toMatchObject({ draft: "¿Por qué?", canSend: true });

    refreshResultsPanelInquiries();
    await vi.advanceTimersByTimeAsync(0);
    expect(getResultsPanelState().canInquire).toBe(false);
    expect(getResultsPanelState().inquiry).toMatchObject({
      draft: "¿Por qué?",
      canSend: false,
    });
    await sendResultsPanelInquiry();
    expect(inquire).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(5000);
    expect(getResultsPanelState().canInquire).toBe(true);
    expect(getResultsPanelState().inquiry).toMatchObject({ draft: "¿Por qué?", canSend: true });
    await sendResultsPanelInquiry();
    expect(inquire).toHaveBeenCalledTimes(1);
  });
});
