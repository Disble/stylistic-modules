import type { AskInquiry, InquiryCard, InquiryDocument } from "@stylistic/core";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import type { LedgerEntry } from "../../domain/review/ReviewLedger";
import {
  allowResultsPanelInquiryWeb,
  closeResultsPanelInquiry,
  editResultsPanelInquiry,
  getResultsPanelState,
  openResultsPanelInquiry,
  refreshResultsPanelInquiries,
  resetResultsPanelState,
  restoreResultsPanel,
  sendResultsPanelInquiry,
} from "../ResultsPanelStore";
import type { ResultsPanelDeps, ResultsPanelInquiries } from "../SuggestionCardRenderer";
import { flushPromises } from "./HookRuntimeTestHelper";
import { deferred, makeSuggestion } from "./TaskpaneTestHelper";

/** What the fake hub answers to any normal question. */
const REPLY = { threadId: "thread-1", answer: "Porque se repite." };

/** A synthetic reply that suggests searching the web. */
const SOURCED_REPLY = {
  threadId: "thread-1",
  answer: "Razón [1].",
  sources: [
    {
      number: 1,
      title: "Manual sintético",
      url: "https://example.org/manual",
      kind: "specialist" as const,
    },
  ],
  webSuggested: true,
};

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

/** Inquiry capabilities used by these tests, including the document read. */
type TestInquiries = ResultsPanelInquiries & {
  readInquiry?: (
    cardId: string,
    card: InquiryCard
  ) => InquiryDocument | Promise<InquiryDocument | undefined> | undefined;
};

/** Builds panel dependencies that ask through the given double. */
function makeDeps(
  inquire: Mock<AskInquiry>,
  overrides: Partial<Omit<TestInquiries, "inquire">> = {}
): ResultsPanelDeps {
  return {
    navigateToText: vi.fn(),
    acceptSuggestion: vi.fn(),
    rejectSuggestion: vi.fn(),
    discardSuggestions: vi.fn(),
    reinstateSuggestions: vi.fn(),
    inquiries: {
      canInquire: vi.fn().mockResolvedValue(true),
      inquire,
      ...overrides,
    },
  } as unknown as ResultsPanelDeps;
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

describe("results panel pending web inquiries", () => {
  beforeEach(() => {
    resetResultsPanelState();
  });

  afterEach(() => {
    resetResultsPanelState();
  });

  it("keeps each card's pending web search separate while another card also waits", async () => {
    const allowA = deferred<typeof SOURCED_REPLY>();
    const allowB = deferred<typeof SOURCED_REPLY>();
    const inquire = vi.fn<AskInquiry>().mockImplementation((request) => {
      if ("threadId" in request && request.allowWeb) {
        return request.threadId === "thread-a" ? allowA.promise : allowB.promise;
      }
      return Promise.resolve({
        ...SOURCED_REPLY,
        threadId: request.question === "¿A?" ? "thread-a" : "thread-b",
        answer: "Porque sí.",
      });
    });
    const deps = makeDeps(inquire);
    await show(deps);

    draft("a", "¿A?");
    await sendResultsPanelInquiry();
    editResultsPanelInquiry(" borrador A ");
    const allowedA = allowResultsPanelInquiryWeb();
    expect(getResultsPanelState().inquiry).toMatchObject({ pending: true, pendingWeb: true });
    closeResultsPanelInquiry();

    draft("b", "¿B?");
    await sendResultsPanelInquiry();
    editResultsPanelInquiry(" borrador B ");
    const allowedB = allowResultsPanelInquiryWeb();
    expect(getResultsPanelState().inquiry).toMatchObject({ pending: true, pendingWeb: true });
    closeResultsPanelInquiry();

    openResultsPanelInquiry("a");
    expect(getResultsPanelState().inquiry).toMatchObject({
      card: { id: "a" },
      pending: true,
      pendingWeb: true,
      draft: " borrador A ",
    });

    allowA.resolve({ ...SOURCED_REPLY, answer: "Con la web A.", webSuggested: false });
    allowB.resolve({ ...SOURCED_REPLY, answer: "Con la web B.", webSuggested: false });
    await Promise.all([allowedA, allowedB]);
    expect(getResultsPanelState().inquiry).toMatchObject({
      card: { id: "a" },
      pending: false,
      pendingWeb: false,
      draft: " borrador A ",
    });
  });

  describe("the document around the card", () => {
    it("reads the host document once on the first question and sends its neighbouring paragraphs", async () => {
      const inquire = vi.fn<AskInquiry>().mockResolvedValue(REPLY);
      const readInquiry = vi.fn().mockResolvedValue({
        paragraphs: ["Anterior.", "", "The blue boat.", "", "Siguiente."],
        place: { paragraph: 2, from: 4, to: 8 },
      });
      const deps = makeDeps(inquire, { readInquiry });
      await show(deps, [entry("a")]);

      draft("a", "¿Por qué?");
      const sent = sendResultsPanelInquiry();
      expect(getResultsPanelState().inquiry).toMatchObject({ pending: true, canSend: false });
      expect(inquire).not.toHaveBeenCalled();
      await sent;

      expect(readInquiry).toHaveBeenCalledTimes(1);
      expect(inquire.mock.calls[0]?.[0]).toMatchObject({
        question: "¿Por qué?",
        surrounding: { before: "Anterior.\n\n\n\nThe ", after: " boat.\n\n\n\nSiguiente." },
      });
      editResultsPanelInquiry("Otra.");
      await sendResultsPanelInquiry();
      expect(readInquiry).toHaveBeenCalledTimes(1);
      expect(inquire.mock.calls[1]?.[0]).toMatchObject({ threadId: "thread-1", question: "Otra." });
    });

    it("falls back to the card excerpt when the host read fails and still asks", async () => {
      const inquire = vi.fn<AskInquiry>().mockResolvedValue(REPLY);
      const readInquiry = vi.fn().mockRejectedValue(new Error("no document"));
      const deps = makeDeps(inquire, { readInquiry });
      await show(deps, [entry("a")]);

      draft("a", "¿Por qué?");
      await sendResultsPanelInquiry();

      expect(inquire).toHaveBeenCalledTimes(1);
      expect(inquire.mock.calls[0]?.[0]).toMatchObject({
        question: "¿Por qué?",
        surrounding: { before: "Contexto con ", after: "." },
      });
    });

    it("keeps the draft and sends nothing when access is revoked while the read is pending", async () => {
      type Read = { paragraphs: string[]; place: { paragraph: number; from: number; to: number } };
      const read = deferred<Read>();
      const check = vi
        .fn<() => Promise<boolean>>()
        .mockResolvedValueOnce(true)
        .mockResolvedValue(false);
      const inquire = vi.fn<AskInquiry>().mockResolvedValue(REPLY);
      const deps = makeDeps(inquire, { canInquire: check, readInquiry: () => read.promise });
      await show(deps, [entry("a")]);

      draft("a", "¿Por qué?");
      const sent = sendResultsPanelInquiry();
      expect(getResultsPanelState().inquiry).toMatchObject({ pending: true });
      refreshResultsPanelInquiries();
      await flushPromises();
      read.resolve({ paragraphs: ["The blue boat."], place: { paragraph: 0, from: 4, to: 8 } });
      await sent;

      expect(inquire).not.toHaveBeenCalled();
      expect(getResultsPanelState().inquiry).toMatchObject({
        draft: "¿Por qué?",
        pending: false,
        canSend: false,
      });
    });

    it("sends nothing when the note changes while the read is pending and keeps the new note's card clean", async () => {
      type Read = { paragraphs: string[]; place: { paragraph: number; from: number; to: number } };
      const read = deferred<Read>();
      const inquire = vi.fn<AskInquiry>().mockResolvedValue(REPLY);
      const readInquiry = vi.fn(() => read.promise);
      const deps = makeDeps(inquire, { readInquiry });
      await show(deps, [entry("a")], "doc-1");

      draft("a", "¿Nota uno?");
      const sent = sendResultsPanelInquiry();
      await show(deps, [entry("a")], "doc-2");
      expect(getResultsPanelState().inquiry).toBeUndefined();
      openResultsPanelInquiry("a");
      read.resolve({ paragraphs: ["Otra nota."], place: { paragraph: 0, from: 5, to: 9 } });
      await sent;

      expect(inquire).not.toHaveBeenCalled();
      expect(getResultsPanelState().inquiry).toMatchObject({
        card: { id: "a" },
        draft: "",
        turns: [],
      });
    });
  });

  it("clears the pending web flag after a redraw during the search, so later questions show as sent", async () => {
    const allow = deferred<typeof SOURCED_REPLY>();
    const later = deferred<typeof REPLY>();
    const inquire = vi
      .fn<AskInquiry>()
      .mockResolvedValueOnce(SOURCED_REPLY)
      .mockReturnValueOnce(allow.promise)
      .mockReturnValueOnce(later.promise);
    const deps = makeDeps(inquire);
    await show(deps, [entry("a")], "doc-1");
    draft("a", "¿Por qué?");
    await sendResultsPanelInquiry();
    editResultsPanelInquiry(" borrador ");
    const allowed = allowResultsPanelInquiryWeb();
    await show(deps, [entry("a")], "doc-1");
    expect(getResultsPanelState().inquiry).toMatchObject({ pending: true, pendingWeb: true });

    allow.resolve({ ...SOURCED_REPLY, answer: "Con la web.", webSuggested: false });
    await allowed;
    editResultsPanelInquiry("Otra?");
    const sent = sendResultsPanelInquiry();
    expect(getResultsPanelState().inquiry).toMatchObject({ pending: true, pendingWeb: false });
    later.resolve(REPLY);
    await sent;
  });
});
