import type { AskInquiry, InquiryReply } from "@stylistic/core";
import { afterEach, describe, expect, it, vi, type Mock } from "vitest";

import type { LedgerEntry } from "../../domain/review/ReviewLedger";
import {
  closeResultsPanelInquiry,
  editResultsPanelInquiry,
  getResultsPanelState,
  openResultsPanelInquiry,
  resetResultsPanelState,
  restoreResultsPanel,
  sendResultsPanelInquiry,
  stopResultsPanelInquiry,
} from "../ResultsPanelStore";
import type { ResultsPanelDeps, ResultsPanelInquiries } from "../SuggestionCardRenderer";
import { flushPromises } from "./HookRuntimeTestHelper";
import { deferred, makeSuggestion } from "./TaskpaneTestHelper";

/** What the fake hub answers to any question. */
const REPLY = { threadId: "thread-1", answer: "Porque se repite." };

/** Builds a ledger entry for one invented suggestion with the given outcome. */
function entry(id: string, review: LedgerEntry["review"] = { kind: "pending" }): LedgerEntry {
  return {
    analysisId: "analysis-1",
    recordedAt: "2026-12-09T10:00:00.000Z",
    isSelection: false,
    suggestion: makeSuggestion({ id }),
    review,
  };
}

/** Builds panel dependencies that ask questions, with doubles a test can override. */
function makeDeps({
  inquire = vi.fn<AskInquiry>().mockResolvedValue(REPLY),
  ...overrides
}: Partial<Omit<ResultsPanelInquiries, "inquire">> & { inquire?: Mock<AskInquiry> } = {}) {
  const inquiries = {
    canInquire: vi.fn().mockResolvedValue(true),
    inquire,
    ...overrides,
  };
  return { deps: { inquiries } as unknown as ResultsPanelDeps, ...inquiries };
}

/** Shows a review and waits until the hub said whether it takes questions. */
async function show(
  deps: ResultsPanelDeps,
  entries: readonly LedgerEntry[] = [entry("a"), entry("b")],
  review?: string
): Promise<void> {
  restoreResultsPanel(entries, deps, { review });
  await flushPromises();
}

/** Opens the card and writes the question without sending it. */
function draft(cardId: string, question: string): void {
  openResultsPanelInquiry(cardId);
  editResultsPanelInquiry(question);
}

describe("continuity of an inquiry in the panel store", () => {
  afterEach(() => {
    resetResultsPanelState();
    vi.useRealTimers();
  });

  it("stops at once, keeps the next draft, calls the hub stop and ignores its result and the late reply", async () => {
    const late = deferred<InquiryReply>();
    const stop = vi.fn().mockRejectedValue(new Error("ignored"));
    const inquire = vi.fn<AskInquiry>().mockReturnValue(late.promise);
    const { deps } = makeDeps({
      inquire,
      inquiryAvailability: () => Promise.resolve({ available: true, progress: true }),
      inquiryStop: stop,
      inquiryProgress: () => Promise.resolve({ steps: [] }),
    } as never);
    await show(deps, [entry("a")]);
    draft("a", "¿Por qué?");
    const sent = sendResultsPanelInquiry();
    const progressId = (inquire.mock.calls[0]?.[0] as { progressId?: string }).progressId;
    editResultsPanelInquiry("Siguiente borrador");

    stopResultsPanelInquiry();

    expect(stop).toHaveBeenCalledWith(progressId);
    expect(getResultsPanelState().inquiry).toMatchObject({
      pending: false,
      draft: "Siguiente borrador",
      history: [
        {
          kind: "attempt",
          attempt: {
            question: "¿Por qué?",
            failure: { kind: "stopped" },
            steps: [],
            retried: false,
          },
        },
      ],
    });
    late.resolve(REPLY);
    await sent;
    expect(getResultsPanelState().inquiry?.history).toHaveLength(1);
    expect(getResultsPanelState().inquiry?.turns).toEqual([]);
  });
});

describe("isolation of one card's conversation", () => {
  it("keeps one conversation per card and a late answer out of another card's panel", async () => {
    const late = deferred<InquiryReply>();
    const { deps } = makeDeps({ inquire: vi.fn<AskInquiry>().mockReturnValue(late.promise) });
    await show(deps);

    draft("a", "Sobre a");
    const sent = sendResultsPanelInquiry();
    closeResultsPanelInquiry();
    draft("b", "Sobre b");
    late.resolve(REPLY);
    await sent;

    expect(getResultsPanelState().inquiry).toMatchObject({
      card: { id: "b" },
      draft: "Sobre b",
      turns: [],
    });
    closeResultsPanelInquiry();
    openResultsPanelInquiry("a");
    expect(getResultsPanelState().inquiry?.turns).toMatchObject([
      { question: "Sobre a", answer: REPLY.answer },
    ]);
  });

  it("forgets the conversations of another document and ignores their late answers", async () => {
    const late = deferred<InquiryReply>();
    const { deps } = makeDeps({ inquire: vi.fn<AskInquiry>().mockReturnValue(late.promise) });
    await show(deps, [entry("a")], "doc-1");
    draft("a", "¿Por qué?");
    const sent = sendResultsPanelInquiry();

    await show(deps, [entry("a")], "doc-2");
    expect(getResultsPanelState().inquiry).toBeUndefined();
    openResultsPanelInquiry("a");
    late.resolve(REPLY);
    await sent;

    expect(getResultsPanelState().inquiry).toMatchObject({ draft: "", turns: [] });
  });

  it("keeps the open conversation when the same review is drawn again, while its card still waits", async () => {
    const { deps } = makeDeps();
    await show(deps, [entry("a"), entry("b")], "doc-1");
    draft("a", "¿Por qué?");

    await show(deps, [entry("a"), entry("b", { kind: "resolved", action: "accept" })], "doc-1");
    expect(getResultsPanelState().inquiry).toMatchObject({ draft: "¿Por qué?" });

    await show(deps, [entry("a", { kind: "resolved", action: "accept" })], "doc-1");
    expect(getResultsPanelState().inquiry).toBeUndefined();
  });
});
