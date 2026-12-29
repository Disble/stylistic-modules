import type { AskInquiry } from "@stylistic/core";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import type { LedgerEntry } from "../../domain/review/ReviewLedger";
import {
  allowResultsPanelInquiryWeb,
  closeResultsPanelInquiry,
  editResultsPanelInquiry,
  getResultsPanelState,
  openResultsPanelInquiry,
  resetResultsPanelState,
  restoreResultsPanel,
  sendResultsPanelInquiry,
} from "../ResultsPanelStore";
import type { ResultsPanelDeps } from "../SuggestionCardRenderer";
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

/** Builds panel dependencies that ask through the given double. */
function makeDeps(inquire: Mock<AskInquiry>): ResultsPanelDeps {
  return {
    navigateToText: vi.fn(),
    acceptSuggestion: vi.fn(),
    rejectSuggestion: vi.fn(),
    discardSuggestions: vi.fn(),
    reinstateSuggestions: vi.fn(),
    inquiries: {
      canInquire: vi.fn().mockResolvedValue(true),
      inquire,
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
