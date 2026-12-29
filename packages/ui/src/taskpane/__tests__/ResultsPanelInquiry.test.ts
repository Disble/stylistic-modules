import type { AskInquiry } from "@stylistic/core";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import type { LedgerEntry } from "../../domain/review/ReviewLedger";
import {
  allowResultsPanelInquiryWeb,
  clearResultsPanelInquiryReturn,
  closeResultsPanelInquiry,
  declineResultsPanelInquiryWeb,
  editResultsPanelInquiry,
  getResultsPanelState,
  openResultsPanelInquiry,
  openResultsPanelSource,
  refreshResultsPanelInquiries,
  resetResultsPanelState,
  restoreResultsPanel,
  sendResultsPanelInquiry,
  setResultsPanelFeedbackComment,
  toggleResultsPanelFeedback,
} from "../ResultsPanelStore";
import type { ResultsPanelDeps, ResultsPanelInquiries } from "../SuggestionCardRenderer";
import { flushPromises } from "./HookRuntimeTestHelper";
import { deferred, makeSuggestion } from "./TaskpaneTestHelper";

/** What the fake hub answers to any question. */
const REPLY = { threadId: "thread-1", answer: "Porque se repite." };

/** A synthetic sourced reply with activity and a web suggestion. */
const SOURCED_REPLY = {
  threadId: "thread-1",
  answer: "Raz�n [1] y [2].",
  sources: [
    {
      number: 1,
      title: "Manual sint�tico",
      url: "https://example.org/manual",
      kind: "specialist" as const,
    },
    {
      number: 2,
      title: "P�gina sint�tica",
      url: "http://example.org/page",
      kind: "web" as const,
      consultedAt: "2026-02-03T00:00:00.000Z",
    },
  ],
  activity: [
    { tool: "search_rae", query: "palabra", outcome: "ok" as const, durationMs: 10 },
    { tool: "search_web", query: "dato", outcome: "error" as const, durationMs: 20 },
  ],
  webSuggested: true,
};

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

/** Builds panel dependencies that can ask questions, with doubles a test can override. */
function makeDeps({
  inquire = vi.fn<AskInquiry>().mockResolvedValue(REPLY),
  ...overrides
}: Partial<Omit<ResultsPanelInquiries, "inquire">> & { inquire?: Mock<AskInquiry> } = {}) {
  const inquiries = {
    canInquire: vi.fn().mockResolvedValue(true),
    inquire,
    ...overrides,
  };
  const deps = {
    navigateToText: vi.fn(),
    acceptSuggestion: vi.fn(),
    rejectSuggestion: vi.fn(),
    discardSuggestions: vi.fn(),
    reinstateSuggestions: vi.fn(),
    inquiries,
  };
  return { deps: deps as ResultsPanelDeps, ...inquiries, reviewActions: deps };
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

describe("results panel inquiries", () => {
  beforeEach(() => {
    resetResultsPanelState();
  });

  afterEach(() => {
    resetResultsPanelState();
  });

  describe("availability", () => {
    it("offers questions once the hub says so, asking it once per panel and spending no question", async () => {
      const { deps, canInquire, inquire } = makeDeps();

      restoreResultsPanel([entry("a"), entry("b")], deps);
      expect(getResultsPanelState().canInquire).toBe(false);
      await flushPromises();

      expect(getResultsPanelState().canInquire).toBe(true);
      expect(canInquire).toHaveBeenCalledTimes(1);
      expect(inquire).not.toHaveBeenCalled();
    });

    it.each<[string, () => ResultsPanelDeps]>([
      ["the hub refuses", () => makeDeps({ canInquire: () => Promise.resolve(false) }).deps],
      ["the check fails", () => makeDeps({ canInquire: () => Promise.reject(new Error()) }).deps],
      ["the host cannot ask", () => ({ ...makeDeps().deps, inquiries: undefined })],
    ])("stays hidden when %s", async (_reason, depsOf) => {
      await show(depsOf());
      openResultsPanelInquiry("a");

      expect(getResultsPanelState().canInquire).toBe(false);
      expect(getResultsPanelState().inquiry).toBeUndefined();
    });

    it("adds only the entry when the hub answers late, whatever the author was writing", async () => {
      const late = deferred<boolean>();
      restoreResultsPanel([entry("a")], makeDeps({ canInquire: () => late.promise }).deps);
      toggleResultsPanelFeedback("a");
      setResultsPanelFeedbackComment("a", "A medias");
      const { cards } = getResultsPanelState();

      late.resolve(true);
      await flushPromises();

      expect(getResultsPanelState().canInquire).toBe(true);
      expect(getResultsPanelState().cards).toBe(cards);
      expect(cards[0]).toMatchObject({ feedbackOpen: true, feedbackComment: "A medias" });
    });

    it("ignores the answer of a check that belongs to a replaced panel or an earlier hub client", async () => {
      const late = deferred<boolean>();
      const canInquire = vi.fn().mockReturnValueOnce(late.promise).mockResolvedValue(false);
      const { deps } = makeDeps({ canInquire });
      restoreResultsPanel([entry("a")], deps);

      refreshResultsPanelInquiries();
      late.resolve(true);
      await flushPromises();

      expect(canInquire).toHaveBeenCalledTimes(2);
      expect(getResultsPanelState().canInquire).toBe(false);
    });
  });

  describe("access while a conversation is open", () => {
    it("sends nothing while renewed access is undecided or refused, keeps the draft, and sends only when the author asks after a regrant", async () => {
      const check = vi
        .fn<() => Promise<boolean>>()
        .mockResolvedValueOnce(true)
        .mockReturnValueOnce(new Promise<boolean>(() => undefined));
      const { deps, inquire } = makeDeps({ canInquire: check });
      await show(deps, [entry("a")]);
      draft("a", "¿Por qué?");

      refreshResultsPanelInquiries();
      await sendResultsPanelInquiry();

      expect(inquire).not.toHaveBeenCalled();
      expect(getResultsPanelState().inquiry).toMatchObject({
        draft: "¿Por qué?",
        pending: false,
        canSend: false,
      });

      let deny: (allowed: boolean) => void = () => undefined;
      check.mockReturnValueOnce(new Promise<boolean>((resolve) => (deny = resolve)));
      refreshResultsPanelInquiries();
      deny(false);
      await flushPromises();
      await sendResultsPanelInquiry();

      expect(inquire).not.toHaveBeenCalled();
      expect(getResultsPanelState()).toMatchObject({
        canInquire: false,
        inquiry: { draft: "¿Por qué?", pending: false, canSend: false },
      });

      let regrant: (allowed: boolean) => void = () => undefined;
      check.mockReturnValueOnce(new Promise<boolean>((resolve) => (regrant = resolve)));
      refreshResultsPanelInquiries();
      await sendResultsPanelInquiry();
      regrant(true);
      await flushPromises();

      expect(inquire).not.toHaveBeenCalled();
      expect(getResultsPanelState().inquiry).toMatchObject({ draft: "¿Por qué?", canSend: true });
      await sendResultsPanelInquiry();

      expect(inquire).toHaveBeenCalledTimes(1);
      expect(inquire.mock.calls[0][0]).toMatchObject({ question: "¿Por qué?" });
    });

    it("ignores a late grant from an earlier check while the latest check is still pending", async () => {
      let earlier: (allowed: boolean) => void = () => undefined;
      let latest: (allowed: boolean) => void = () => undefined;
      const check = vi
        .fn<() => Promise<boolean>>()
        .mockResolvedValueOnce(true)
        .mockReturnValueOnce(new Promise<boolean>((resolve) => (earlier = resolve)))
        .mockReturnValueOnce(new Promise<boolean>((resolve) => (latest = resolve)));
      const { deps, inquire } = makeDeps({ canInquire: check });
      await show(deps, [entry("a")]);
      draft("a", "¿Por qué?");

      refreshResultsPanelInquiries();
      refreshResultsPanelInquiries();
      earlier(true);
      await flushPromises();
      await sendResultsPanelInquiry();

      expect(inquire).not.toHaveBeenCalled();
      expect(getResultsPanelState().canInquire).toBe(false);
      latest(true);
      await flushPromises();
      expect(getResultsPanelState().canInquire).toBe(true);
      expect(getResultsPanelState().inquiry?.canSend).toBe(true);
    });
  });

  describe("one card", () => {
    it("opens from a card waiting for the author and from no other", async () => {
      const { deps } = makeDeps();
      await show(deps, [
        entry("a"),
        entry("done", { kind: "resolved", action: "accept" }),
        entry("failed", { kind: "apply-failed", reason: "not-found", message: "m" }),
      ]);

      for (const id of ["done", "failed", "missing"]) {
        openResultsPanelInquiry(id);
        expect(getResultsPanelState().inquiry).toBeUndefined();
      }
      openResultsPanelInquiry("a");

      expect(getResultsPanelState().inquiry).toMatchObject({
        card: { id: "a", anchor: "texto original", suggestedText: "texto sugerido" },
        turns: [],
        draft: "",
        pending: false,
        canSend: false,
      });
    });

    it("sends the captured card first and only the thread afterwards", async () => {
      const { deps, inquire } = makeDeps();
      await show(deps);

      draft("a", " ¿Por qué? ");
      const sent = sendResultsPanelInquiry();
      expect(getResultsPanelState().inquiry).toMatchObject({ pending: true, canSend: false });
      await sent;
      editResultsPanelInquiry("¿Y si lo dejo?");
      await sendResultsPanelInquiry();

      expect(inquire.mock.calls[0][0]).toMatchObject({
        question: "¿Por qué?",
        card: { id: "a", context: "Contexto con texto original." },
        surrounding: { before: "Contexto con ", after: "." },
      });
      expect(inquire.mock.calls[1][0]).toEqual({
        threadId: "thread-1",
        question: "¿Y si lo dejo?",
      });
      expect(getResultsPanelState().inquiry?.turns).toMatchObject([
        { question: "¿Por qué?", answer: REPLY.answer },
        { question: "¿Y si lo dejo?", answer: REPLY.answer },
      ]);
    });

    it("keeps the exact draft after a failure and sends it again only when asked", async () => {
      const inquire = vi
        .fn<AskInquiry>()
        .mockRejectedValueOnce(new Error("x"))
        .mockResolvedValue(REPLY);
      const { deps } = makeDeps({ inquire });
      await show(deps);

      draft("a", " ¿Por qué? ");
      await sendResultsPanelInquiry();

      expect(inquire).toHaveBeenCalledTimes(1);
      expect(getResultsPanelState().inquiry).toMatchObject({
        draft: " ¿Por qué? ",
        error: "No se pudo obtener la respuesta. Puedes volver a intentarlo.",
        canSend: true,
        turns: [],
      });

      await sendResultsPanelInquiry();
      expect(getResultsPanelState().inquiry).toMatchObject({ draft: "", error: "" });
      expect(getResultsPanelState().inquiry?.turns).toHaveLength(1);
    });

    it("asks about the host's own card when it holds more than the suggestion", async () => {
      const { suggestedText: _shown, ...shared } = makeSuggestion({ id: "a", anchor: "llego" });
      const own = { ...shared, original: "llegó", proposed: "" };
      const { deps, inquire } = makeDeps({ cardOf: (id) => (id === "a" ? own : undefined) });
      await show(deps);

      draft("a", "¿Por qué?");
      await sendResultsPanelInquiry();
      closeResultsPanelInquiry();
      openResultsPanelInquiry("b");

      expect(inquire.mock.calls[0][0]).toMatchObject({
        card: { anchor: "llego", original: "llegó", suggestedText: "" },
      });
      expect(getResultsPanelState().inquiry).toBeUndefined();
    });
  });

  it("goes back to the same pending card without resolving it or touching the document", async () => {
    const { deps, reviewActions } = makeDeps();
    await show(deps);
    const cardsBefore = getResultsPanelState().cards;

    draft("a", "¿Por qué?");
    await sendResultsPanelInquiry();
    closeResultsPanelInquiry();

    expect(getResultsPanelState()).toMatchObject({
      inquiry: undefined,
      inquiryReturnCardId: "a",
      cards: cardsBefore,
    });
    clearResultsPanelInquiryReturn();
    expect(getResultsPanelState().inquiryReturnCardId).toBeUndefined();
    const { inquiries: _inquiries, ...actions } = reviewActions;
    for (const action of Object.values(actions)) {
      expect(action).not.toHaveBeenCalled();
    }
  });

  describe("sources, activity and web permission", () => {
    it("carries sources and activity into the visible turns and opens only http and https links in the host", async () => {
      const openExternal = vi.fn();
      const { deps } = makeDeps({
        inquire: vi.fn<AskInquiry>().mockResolvedValue(SOURCED_REPLY),
        openExternal,
      });
      await show(deps);
      draft("a", "�Por qu�?");
      await sendResultsPanelInquiry();

      expect(getResultsPanelState().inquiry).toMatchObject({
        canAllowWeb: true,
        turns: [
          {
            sources: SOURCED_REPLY.sources,
            activity: SOURCED_REPLY.activity,
            webSuggested: true,
            webAllowed: false,
          },
        ],
      });

      openResultsPanelSource("https://example.org/a");
      openResultsPanelSource("http://example.org/b");
      openResultsPanelSource("javascript:alert(1)");
      openResultsPanelSource("ftp://example.org/c");
      openResultsPanelSource("no es una url");

      expect(openExternal.mock.calls).toEqual([
        ["https://example.org/a"],
        ["http://example.org/b"],
      ]);
    });

    it("sends web permission through the same pending state without touching the draft, gated by current access", async () => {
      const allowedReply = { ...SOURCED_REPLY, answer: "Con la web [2].", webSuggested: false };
      let deny: (allowed: boolean) => void = () => undefined;
      let regrant: (allowed: boolean) => void = () => undefined;
      const check = vi
        .fn<() => Promise<boolean>>()
        .mockResolvedValueOnce(true)
        .mockReturnValueOnce(new Promise<boolean>((resolve) => (deny = resolve)))
        .mockReturnValueOnce(new Promise<boolean>((resolve) => (regrant = resolve)));
      const inquire = vi
        .fn<AskInquiry>()
        .mockResolvedValueOnce(SOURCED_REPLY)
        .mockResolvedValueOnce(allowedReply);
      const { deps } = makeDeps({ canInquire: check, inquire });
      await show(deps, [entry("a")]);
      draft("a", "�Por qu�?");
      await sendResultsPanelInquiry();
      editResultsPanelInquiry(" borrador ");

      refreshResultsPanelInquiries();
      expect(getResultsPanelState().inquiry).toMatchObject({
        canAllowWeb: false,
        draft: " borrador ",
      });
      await allowResultsPanelInquiryWeb();
      expect(inquire).toHaveBeenCalledTimes(1);
      expect(getResultsPanelState().inquiry).toMatchObject({ pending: false, draft: " borrador " });

      deny(false);
      await flushPromises();
      await allowResultsPanelInquiryWeb();
      expect(inquire).toHaveBeenCalledTimes(1);

      refreshResultsPanelInquiries();
      expect(getResultsPanelState().inquiry).toMatchObject({
        canAllowWeb: false,
        draft: " borrador ",
      });
      await allowResultsPanelInquiryWeb();
      expect(inquire).toHaveBeenCalledTimes(1);

      regrant(true);
      await flushPromises();
      expect(getResultsPanelState().inquiry?.canAllowWeb).toBe(true);
      const allowed = allowResultsPanelInquiryWeb();
      expect(getResultsPanelState().inquiry).toMatchObject({
        pending: true,
        pendingWeb: true,
        draft: " borrador ",
        canAllowWeb: false,
        canSend: false,
      });
      await allowed;

      expect(inquire.mock.calls[1]).toStrictEqual([
        { threadId: "thread-1", question: "�Por qu�?", allowWeb: true },
      ]);
      expect(getResultsPanelState().inquiry).toMatchObject({
        pending: false,
        pendingWeb: false,
        draft: " borrador ",
        canAllowWeb: false,
        turns: [{ webAllowed: false }, { answer: "Con la web [2].", webAllowed: true }],
      });
    });

    it("offers the web prompt again after a failed search without losing the draft", async () => {
      const inquire = vi
        .fn<AskInquiry>()
        .mockResolvedValueOnce(SOURCED_REPLY)
        .mockRejectedValueOnce({ code: "no_model" })
        .mockResolvedValueOnce({ ...SOURCED_REPLY, answer: "Con la web.", webSuggested: false });
      const { deps } = makeDeps({ inquire });
      await show(deps);
      draft("a", "�Por qu�?");
      await sendResultsPanelInquiry();
      editResultsPanelInquiry(" borrador ");

      await allowResultsPanelInquiryWeb();
      expect(getResultsPanelState().inquiry).toMatchObject({
        pending: false,
        error: "Selecciona un modelo para las consultas en Stylistic Hub.",
        canAllowWeb: true,
        draft: " borrador ",
      });
      expect(getResultsPanelState().inquiry?.turns).toHaveLength(1);

      await allowResultsPanelInquiryWeb();
      expect(inquire).toHaveBeenCalledTimes(3);
      expect(inquire.mock.calls[2]).toStrictEqual([
        { threadId: "thread-1", question: "�Por qu�?", allowWeb: true },
      ]);
      expect(getResultsPanelState().inquiry?.turns[1]).toMatchObject({ webAllowed: true });
    });

    it("hides the web prompt on decline without sending or losing the draft", async () => {
      const inquire = vi.fn<AskInquiry>().mockResolvedValue(SOURCED_REPLY);
      const { deps } = makeDeps({ inquire });
      await show(deps);
      draft("a", "�Por qu�?");
      await sendResultsPanelInquiry();
      editResultsPanelInquiry(" borrador ");
      expect(getResultsPanelState().inquiry?.canAllowWeb).toBe(true);

      declineResultsPanelInquiryWeb();

      expect(getResultsPanelState().inquiry).toMatchObject({
        canAllowWeb: false,
        draft: " borrador ",
      });
      expect(inquire).toHaveBeenCalledTimes(1);
      expect(getResultsPanelState().inquiry?.turns).toHaveLength(1);
    });
  });

  describe("isolation", () => {
    it("keeps one conversation per card and a late answer out of another card's panel", async () => {
      const late = deferred<typeof REPLY>();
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
      const late = deferred<typeof REPLY>();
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
});
