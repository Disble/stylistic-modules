/* global RequestInit */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ReviewLedger } from "@stylistic/ui";
import {
  createOffice,
  createTaskpaneDocument,
  getTaskpaneMocks,
  makeSuggestion,
  resetTaskpaneHarness,
  teardownTaskpaneHarness,
} from "./TaskpaneTestHelper";
import { flushTaskpaneWork, importTaskpaneRuntime } from "./TaskpaneRuntimeTestHelper";

/** Address the fake hub serves the pane from. */
const HUB_ORIGIN = "https://hub.test:41730";

/** Answers a request as the hub does: a status and a JSON body. */
function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

describe("taskpane inquiry wiring", () => {
  const mocks = getTaskpaneMocks();
  const fetchStub = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

  beforeEach(() => {
    resetTaskpaneHarness();
    for (const method of ["log", "warn", "error"] as const) {
      vi.spyOn(console, method).mockImplementation(() => {});
    }
    const officeHarness = createOffice();
    vi.stubGlobal("fetch", fetchStub);
    vi.stubGlobal("location", { origin: HUB_ORIGIN });
    (globalThis as any).document = createTaskpaneDocument();
    (globalThis as any).Office = officeHarness.office;
    (globalThis as any).triggerReady = officeHarness.triggerReady;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    teardownTaskpaneHarness();
  });

  /** Opens the pane on a document whose saved review has two pending suggestions. */
  async function openTaskpane() {
    const review = ReviewLedger.empty().recordAnalysis({
      analysisId: "a1",
      isSelection: false,
      recordedAt: "2026-12-08T09:00:00.000Z",
      suggestions: [makeSuggestion({ id: "s-1" }), makeSuggestion({ id: "s-2" })],
      failures: [],
    });
    mocks.ledgerLoad.mockResolvedValue({ status: "loaded", snapshot: review.toSnapshot() });
    mocks.getPendingSuggestionIds.mockResolvedValue(new Set(["s-1", "s-2"]));
    await importTaskpaneRuntime();
    (globalThis as any).triggerReady({ host: "Word" });
    await flushTaskpaneWork(40);
    return import("@stylistic/ui");
  }

  /** The requests the pane sent to the inquiry routes. */
  function inquiryRequests() {
    return fetchStub.mock.calls.flatMap(([url, init]) =>
      url.includes("/inquiries")
        ? {
            url,
            method: init.method,
            token: (init.headers as Record<string, string>).Authorization,
            body: init.body === undefined ? undefined : JSON.parse(init.body as string),
          }
        : []
    );
  }

  it("asks the hub about a pending card with the pane's token, and leaves the review as it was", async () => {
    fetchStub.mockImplementation(async (url) =>
      url.endsWith("/availability")
        ? reply(200, { available: true })
        : reply(200, { threadId: "t-1", answer: "Porque se repite." })
    );
    const ui = await openTaskpane();
    expect(ui.getResultsPanelState().canInquire).toBe(true);
    const { cards } = ui.getResultsPanelState();

    ui.openResultsPanelInquiry("s-1");
    ui.editResultsPanelInquiry("¿Por qué?");
    await ui.sendResultsPanelInquiry();

    expect(ui.getResultsPanelState().inquiry?.turns).toMatchObject([
      { question: "¿Por qué?", answer: "Porque se repite." },
    ]);
    ui.closeResultsPanelInquiry();
    expect(inquiryRequests()).toEqual([
      {
        url: `${HUB_ORIGIN}/api/v1/inquiries/availability`,
        method: "GET",
        token: "Bearer hub-token-de-prueba",
        body: undefined,
      },
      {
        url: `${HUB_ORIGIN}/api/v1/inquiries`,
        method: "POST",
        token: "Bearer hub-token-de-prueba",
        body: {
          question: "¿Por qué?",
          card: makeSuggestion({ id: "s-1" }),
          surrounding: { before: "Contexto con ", after: "." },
        },
      },
    ]);
    expect(ui.getResultsPanelState().cards).toBe(cards);
    for (const untouched of [
      mocks.acceptSuggestion,
      mocks.rejectSuggestion,
      mocks.navigateToText,
      mocks.feedbackSendFeedback,
      mocks.ledgerSave,
    ]) {
      expect(untouched).not.toHaveBeenCalled();
    }
  });

  it("opens sources in the system browser and repeats the question with web permission", async () => {
    const openBrowserWindow = vi.fn();
    (globalThis as any).Office.context = { ui: { openBrowserWindow } };
    fetchStub.mockImplementation(async (url, init) => {
      if (url.endsWith("/availability")) {
        return reply(200, { available: true });
      }
      const body = JSON.parse(init.body as string) as { allowWeb?: true };
      if (body.allowWeb) {
        return reply(200, {
          threadId: "t-1",
          answer: "Con la web [1].",
          sources: [
            {
              number: 1,
              title: "Página sintética",
              url: "http://example.org/page",
              kind: "web",
            },
          ],
          activity: [{ tool: "search_web", query: "dato", outcome: "ok", durationMs: 8 }],
        });
      }
      return reply(200, {
        threadId: "t-1",
        answer: "Razón [1].",
        sources: [
          {
            number: 1,
            title: "Manual sintético",
            url: "https://example.org/manual",
            kind: "specialist",
          },
        ],
        activity: [{ tool: "search_rae", query: "palabra", outcome: "ok", durationMs: 5 }],
        webSuggested: true,
      });
    });
    const ui = await openTaskpane();
    ui.openResultsPanelInquiry("s-1");
    ui.editResultsPanelInquiry("¿Por qué?");
    await ui.sendResultsPanelInquiry();

    expect(ui.getResultsPanelState().inquiry).toMatchObject({
      canAllowWeb: true,
      turns: [
        {
          sources: [{ title: "Manual sintético", kind: "specialist" }],
          activity: [{ tool: "search_rae", query: "palabra" }],
          webSuggested: true,
        },
      ],
    });
    ui.openResultsPanelSource("https://example.org/manual");
    ui.openResultsPanelSource("javascript:alert(1)");
    expect(openBrowserWindow.mock.calls).toEqual([["https://example.org/manual"]]);

    ui.editResultsPanelInquiry(" borrador ");
    const allowed = ui.allowResultsPanelInquiryWeb();
    expect(ui.getResultsPanelState().inquiry).toMatchObject({
      pending: true,
      draft: " borrador ",
    });
    await allowed;

    expect(ui.getResultsPanelState().inquiry).toMatchObject({
      draft: " borrador ",
      turns: [{ webAllowed: false }, { answer: "Con la web [1].", webAllowed: true }],
    });
    const sentBodies: unknown[] = [];
    for (const request of inquiryRequests()) {
      if (request.method === "POST") {
        sentBodies.push(request.body);
      }
    }
    expect(sentBodies).toEqual([
      {
        question: "¿Por qué?",
        card: makeSuggestion({ id: "s-1" }),
        surrounding: { before: "Contexto con ", after: "." },
      },
      { threadId: "t-1", question: "¿Por qué?", allowWeb: true },
    ]);
  });

  it("uses the progress and models the hub announces, keeping a chosen model per card", async () => {
    fetchStub.mockImplementation(async (url) =>
      url.endsWith("/availability")
        ? reply(200, {
            available: true,
            progress: true,
            models: [
              { id: "b/two", name: "Dos" },
              { id: "a/one", name: "Uno" },
            ],
            defaultModel: "b/two",
          })
        : url.includes("/inquiries/progress/")
          ? reply(200, { steps: [] })
          : reply(200, { threadId: "t-1", answer: "Sí." })
    );
    const ui = await openTaskpane();
    ui.openResultsPanelInquiry("s-1");
    expect(ui.getResultsPanelState().inquiry).toMatchObject({
      models: [
        { id: "b/two", name: "Dos", isDefault: true },
        { id: "a/one", name: "Uno", isDefault: false },
      ],
      selectedModel: "b/two",
    });
    ui.setResultsPanelInquiryModel("a/one");
    ui.editResultsPanelInquiry("¿Por qué?");
    await ui.sendResultsPanelInquiry();
    ui.editResultsPanelInquiry("¿Y si?");
    await ui.sendResultsPanelInquiry();
    const posts = inquiryRequests().filter((request) => request.method === "POST");
    expect(posts).toHaveLength(2);
    expect(posts[0]?.body).toMatchObject({ question: "¿Por qué?", model: "a/one" });
    expect(posts[1]?.body).toMatchObject({ threadId: "t-1", question: "¿Y si?", model: "a/one" });
    const first = posts[0]?.body as { progressId?: string };
    const second = posts[1]?.body as { progressId?: string };
    expect(first.progressId).toMatch(/^[A-Za-z0-9-]{16,64}$/);
    expect(second.progressId).toMatch(/^[A-Za-z0-9-]{16,64}$/);
    expect(second.progressId).not.toBe(first.progressId);
  });

  it("requests alternatives when announced and keeps the reply alternatives in the panel", async () => {
    const alternatives = {
      title: "Otras formas",
      options: [{ intent: "Mantiene el tono.", text: "La tía Bunny estaba ebria." }],
    };
    fetchStub.mockImplementation(async (url) =>
      url.endsWith("/availability")
        ? reply(200, { available: true, alternatives: true })
        : reply(200, { threadId: "t-1", answer: "Sí.", alternatives })
    );
    const ui = await openTaskpane();
    expect(ui.getResultsPanelState().canInquire).toBe(true);
    ui.openResultsPanelInquiry("s-1");
    ui.editResultsPanelInquiry("¿Por qué?");
    await ui.sendResultsPanelInquiry();
    ui.editResultsPanelInquiry("¿Y si?");
    await ui.sendResultsPanelInquiry();
    const posts = inquiryRequests().filter((request) => request.method === "POST");
    expect(posts).toHaveLength(2);
    expect(posts[0]?.body).toMatchObject({ alternatives: true });
    expect(posts[1]?.body).toMatchObject({ threadId: "t-1", alternatives: true });
    expect(ui.getResultsPanelState().inquiry?.turns[0]?.alternatives).toEqual(alternatives);
  });

  it("sends no alternatives when the hub did not announce them", async () => {
    fetchStub.mockImplementation(async (url) =>
      url.endsWith("/availability")
        ? reply(200, { available: true })
        : reply(200, { threadId: "t-1", answer: "Sí." })
    );
    const ui = await openTaskpane();
    ui.openResultsPanelInquiry("s-1");
    ui.editResultsPanelInquiry("¿Por qué?");
    await ui.sendResultsPanelInquiry();
    ui.editResultsPanelInquiry("¿Y si?");
    await ui.sendResultsPanelInquiry();
    const posts = inquiryRequests().filter((request) => request.method === "POST");
    expect(posts).toHaveLength(2);
    expect(posts[0]?.body).not.toHaveProperty("alternatives");
    expect(posts[1]?.body).not.toHaveProperty("alternatives");
  });

  it("opens sources with window.open and noopener when the host has no browser window", async () => {
    const open = vi.fn();
    vi.stubGlobal("window", { open });
    (globalThis as any).Office.context = { ui: {} };
    fetchStub.mockImplementation(async (url) =>
      url.endsWith("/availability")
        ? reply(200, { available: true })
        : reply(200, {
            threadId: "t-1",
            answer: "Razón [1].",
            sources: [
              {
                number: 1,
                title: "Manual sintético",
                url: "https://example.org/manual",
                kind: "specialist",
              },
            ],
          })
    );
    const ui = await openTaskpane();
    ui.openResultsPanelInquiry("s-1");
    ui.editResultsPanelInquiry("¿Por qué?");
    await ui.sendResultsPanelInquiry();
    ui.openResultsPanelSource("https://example.org/manual");

    expect(open).toHaveBeenCalledWith("https://example.org/manual", "_blank", "noopener");
  });

  it.each([401, 404])("offers no inquiry when the hub answers %i", async (status) => {
    fetchStub.mockImplementation(async () => reply(status, { detail: "no" }));

    const ui = await openTaskpane();
    ui.openResultsPanelInquiry("s-1");

    expect(ui.getResultsPanelState().visible).toBe(true);
    expect(ui.getResultsPanelState().canInquire).toBe(false);
    expect(ui.getResultsPanelState().inquiry).toBeUndefined();
    expect(inquiryRequests()).toHaveLength(1);
  });
});
