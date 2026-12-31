import type { AskInquiry, InquiryAvailability, InquiryReply, InquiryStep } from "@stylistic/core";
import { afterEach, describe, expect, it, vi, type Mock } from "vitest";

import type { LedgerEntry } from "../../domain/review/ReviewLedger";
import {
  closeResultsPanelInquiry,
  editResultsPanelInquiry,
  getResultsPanelState,
  openResultsPanelInquiry,
  refreshResultsPanelInquiries,
  resetResultsPanelState,
  restoreResultsPanel,
  sendResultsPanelInquiry,
} from "./ResultsPanelStore";
import type { ResultsPanelDeps, ResultsPanelInquiries } from "../SuggestionCardRenderer";
import { flushPromises } from "../__tests__/HookRuntimeTestHelper";
import { deferred, makeSuggestion } from "../__tests__/TaskpaneTestHelper";

/** What the fake hub answers to any question. */
const REPLY = { threadId: "thread-1", answer: "Porque se repite." };

/** Builds a ledger entry for one invented suggestion. */
function entry(id: string): LedgerEntry {
  return {
    analysisId: "analysis-1",
    recordedAt: "2026-12-09T10:00:00.000Z",
    isSelection: false,
    suggestion: makeSuggestion({ id }),
    review: { kind: "pending" },
  };
}

/** The inquiry capabilities the store reads, including the document read. */
type TestInquiries = ResultsPanelInquiries & {
  inquiryAvailability?: () => Promise<InquiryAvailability>;
  inquiryProgress?: (progressId: string) => Promise<readonly InquiryStep[]>;
  readInquiry?: (
    cardId: string,
    card: { id: string }
  ) =>
    | { paragraphs: string[]; place: { paragraph: number; from: number; to: number } }
    | Promise<
        | {
            paragraphs: string[];
            place: { paragraph: number; from: number; to: number };
          }
        | undefined
      >
    | undefined;
};

/** Builds panel dependencies that can ask questions, with doubles a test can override. */
function makeDeps({
  inquire = vi.fn<AskInquiry>().mockResolvedValue(REPLY),
  ...overrides
}: Partial<Omit<TestInquiries, "inquire">> & { inquire?: Mock<AskInquiry> } = {}) {
  const inquiries = {
    canInquire: vi.fn().mockResolvedValue(true),
    inquire,
    ...overrides,
  };
  return { deps: { inquiries } as unknown as ResultsPanelDeps, ...inquiries };
}

/** Opens the card and writes the question without sending it. */
function draft(cardId: string, question: string): void {
  openResultsPanelInquiry(cardId);
  editResultsPanelInquiry(question);
}

describe("document reads, teardown and replaced cards", () => {
  afterEach(() => {
    resetResultsPanelState();
    vi.useRealTimers();
  });

  const document = {
    paragraphs: ["Contexto con texto original."],
    place: { paragraph: 0, from: 13, to: 27 },
  };

  it("lets a question whose text is being read go on when going back to the card list, without polling while closed", async () => {
    vi.useFakeTimers();
    const read = deferred<{
      paragraphs: string[];
      place: { paragraph: number; from: number; to: number };
    }>();
    const reply = deferred<InquiryReply>();
    const inquire = vi.fn<AskInquiry>().mockReturnValue(reply.promise);
    const progress = vi.fn<() => Promise<readonly InquiryStep[]>>().mockResolvedValue([]);
    const { deps } = makeDeps({
      inquiryAvailability: () => Promise.resolve({ available: true, progress: true }),
      inquiryProgress: progress,
      inquire,
      readInquiry: () => read.promise,
    });
    restoreResultsPanel([entry("a")], deps, { review: "doc-1" });
    await vi.advanceTimersByTimeAsync(0);
    draft("a", "¿Por qué?");
    const sent = sendResultsPanelInquiry();
    expect(inquire).not.toHaveBeenCalled();
    closeResultsPanelInquiry();
    expect(getResultsPanelState().inquiry).toBeUndefined();

    read.resolve(document);
    await vi.advanceTimersByTimeAsync(0);
    expect(inquire).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(progress).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);

    reply.resolve(REPLY);
    await sent;
    openResultsPanelInquiry("a");
    expect(getResultsPanelState().inquiry?.turns).toHaveLength(1);
  });

  it("sends nothing and starts no polling when a read is cancelled by revoked permission or a torn down pane", async () => {
    for (const cancel of ["revoked", "teardown"] as const) {
      vi.useFakeTimers();
      const read = deferred<{
        paragraphs: string[];
        place: { paragraph: number; from: number; to: number };
      }>();
      const inquire = vi.fn<AskInquiry>().mockResolvedValue(REPLY);
      const availability = vi
        .fn<() => Promise<InquiryAvailability>>()
        .mockResolvedValueOnce({ available: true, progress: true })
        .mockResolvedValueOnce({ available: false, progress: false });
      const { deps } = makeDeps({
        inquiryAvailability: availability,
        inquiryProgress: () => Promise.resolve([]),
        inquire,
        readInquiry: () => read.promise,
      });
      restoreResultsPanel([entry("a")], deps, { review: "doc-1" });
      await vi.advanceTimersByTimeAsync(0);
      draft("a", "¿Por qué?");
      sendResultsPanelInquiry();
      if (cancel === "revoked") {
        refreshResultsPanelInquiries();
        await vi.advanceTimersByTimeAsync(0);
      } else {
        resetResultsPanelState();
      }
      read.resolve(document);
      await vi.advanceTimersByTimeAsync(0);
      expect(inquire).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
      if (cancel === "revoked") {
        expect(getResultsPanelState().inquiry).toMatchObject({
          draft: "¿Por qué?",
          pending: false,
        });
      }
      vi.useRealTimers();
    }
  });

  it("sends nothing when the review changes while the text is being read", async () => {
    vi.useFakeTimers();
    const read = deferred<{
      paragraphs: string[];
      place: { paragraph: number; from: number; to: number };
    }>();
    const inquire = vi.fn<AskInquiry>().mockResolvedValue(REPLY);
    const { deps } = makeDeps({
      inquiryAvailability: () => Promise.resolve({ available: true, progress: true }),
      inquiryProgress: () => Promise.resolve([]),
      inquire,
      readInquiry: () => read.promise,
    });
    restoreResultsPanel([entry("a")], deps, { review: "doc-1" });
    await vi.advanceTimersByTimeAsync(0);
    draft("a", "¿Por qué?");
    sendResultsPanelInquiry();
    restoreResultsPanel([entry("a")], deps, { review: "doc-2" });
    await vi.advanceTimersByTimeAsync(0);
    read.resolve(document);
    await vi.advanceTimersByTimeAsync(0);
    expect(inquire).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps the conversation on a proposal change and redraw, follows the current proposal, and drops it for another suggestion", async () => {
    const inquire = vi.fn<AskInquiry>().mockResolvedValue(REPLY);
    const { deps } = makeDeps({
      inquire,
      inquiryAvailability: () =>
        Promise.resolve({ available: true, progress: false, proposalText: true }),
    });
    restoreResultsPanel([entry("a")], deps, { review: "doc-1" });
    await flushPromises();
    openResultsPanelInquiry("a");
    editResultsPanelInquiry("¿Por qué?");
    await sendResultsPanelInquiry();
    editResultsPanelInquiry(" borrador ");

    restoreResultsPanel([entry("a")], deps, { review: "doc-1" });
    await flushPromises();
    expect(getResultsPanelState().inquiry).toMatchObject({
      draft: " borrador ",
      turns: [{ question: "¿Por qué?" }],
    });

    const changes: Array<[string, Partial<ReturnType<typeof makeSuggestion>>]> = [
      ["context", { context: "Otro contexto con texto original." }],
      ["original", { anchor: "otro original" }],
      ["reason", { justification: "Otro motivo." }],
    ];
    for (const [, changed] of changes) {
      resetResultsPanelState();
      restoreResultsPanel([entry("a")], deps, { review: "doc-1" });
      await flushPromises();
      draft("a", "¿Por qué?");
      restoreResultsPanel(
        [{ ...entry("a"), suggestion: makeSuggestion({ id: "a", ...changed }) }],
        deps,
        { review: "doc-1" }
      );
      await flushPromises();
      expect(getResultsPanelState().inquiry).toBeUndefined();
      openResultsPanelInquiry("a");
      expect(getResultsPanelState().inquiry?.turns).toEqual([]);
      expect(getResultsPanelState().inquiry?.draft).toBe("");
    }

    resetResultsPanelState();
    inquire.mockClear();
    const proposed = (text: string): LedgerEntry => ({
      ...entry("a"),
      suggestion: makeSuggestion({ id: "a", suggestedText: text }),
      initialText: "texto sugerido",
    });
    restoreResultsPanel([proposed("turquesa")], deps, { review: "doc-1" });
    await flushPromises();
    openResultsPanelInquiry("a");
    editResultsPanelInquiry("¿Por qué?");
    await sendResultsPanelInquiry();
    restoreResultsPanel([proposed("esmeralda")], deps, { review: "doc-1" });
    await flushPromises();
    expect(getResultsPanelState().inquiry).toMatchObject({
      turns: [{ question: "¿Por qué?" }],
      card: { id: "a" },
    });
    editResultsPanelInquiry("¿Y ahora?");
    await sendResultsPanelInquiry();
    expect(inquire.mock.calls[0]?.[0]).toMatchObject({ card: { suggestedText: "turquesa" } });
    expect(inquire.mock.calls[1]?.[0]).toMatchObject({
      threadId: "thread-1",
      question: "¿Y ahora?",
      currentText: "esmeralda",
    });
  });
});
