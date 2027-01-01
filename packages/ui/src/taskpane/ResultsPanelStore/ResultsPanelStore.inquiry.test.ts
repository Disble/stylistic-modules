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
  retryResultsPanelInquiry,
  sendResultsPanelInquiry,
  setResultsPanelInquiryModel,
} from "./ResultsPanelStore";
import type { ResultsPanelDeps, ResultsPanelInquiries } from "../SuggestionCardRenderer";
import { flushPromises } from "../__tests__/HookRuntimeTestHelper";
import { deferred, makeSuggestion } from "../__tests__/TaskpaneTestHelper";

/** What the fake hub answers to any question. */
const REPLY = { threadId: "thread-1", answer: "Porque se repite." };

/** A synthetic sourced reply with activity and a web suggestion. */
const SOURCED_REPLY = {
  threadId: "thread-1",
  answer: "Razón [1] y [2].",
  sources: [
    {
      number: 1,
      title: "Manual sintético",
      url: "https://example.org/manual",
      kind: "specialist" as const,
    },
    {
      number: 2,
      title: "Página sintética",
      url: "http://example.org/page",
      kind: "web" as const,
      consultedAt: "10/03/2026",
    },
  ],
  activity: [
    { tool: "search_rae", query: "palabra", outcome: "ok" as const, durationMs: 10 },
    { tool: "search_web", query: "dato", outcome: "error" as const, durationMs: 20 },
  ],
  webSuggested: true,
};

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

/** The inquiry capabilities the store reads, including availability and progress. */
type TestInquiries = ResultsPanelInquiries & {
  inquiryAvailability?: () => Promise<InquiryAvailability>;
  inquiryProgress?: (progressId: string) => Promise<readonly InquiryStep[]>;
  readInquiry?: (
    cardId: string,
    card: { id: string }
  ) =>
    | { paragraphs: string[]; place: { paragraph: number; from: number; to: number } }
    | Promise<
        { paragraphs: string[]; place: { paragraph: number; from: number; to: number } } | undefined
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

/** Shows a review and waits until the hub said whether it takes questions. */
async function show(
  deps: ResultsPanelDeps,
  entries: readonly LedgerEntry[] = [entry("a")]
): Promise<void> {
  restoreResultsPanel(entries, deps);
  await flushPromises();
}

/** Opens the card and writes the question without sending it. */
function draft(cardId: string, question: string): void {
  openResultsPanelInquiry(cardId);
  editResultsPanelInquiry(question);
}

describe("progress, steps, models and excerpts", () => {
  afterEach(() => {
    resetResultsPanelState();
    vi.useRealTimers();
  });

  /** Builds a reply with a web suggestion and final steps. */
  const stepped = (steps: InquiryStep[]) => ({ ...SOURCED_REPLY, steps }) as typeof SOURCED_REPLY;

  it("uses the announced progress and models, keeps the model per card and sends it with the next question", async () => {
    const inquiries = vi
      .fn<AskInquiry>()
      .mockResolvedValueOnce(stepped([{ kind: "write_answer", state: "ok", durationMs: 800 }]))
      .mockResolvedValueOnce({
        ...REPLY,
        steps: [{ kind: "write_answer", state: "ok", durationMs: 400 }],
      });
    const availability = vi.fn<() => Promise<InquiryAvailability>>().mockResolvedValue({
      available: true,
      progress: true,
      models: [
        { id: "a/one", name: "Uno" },
        { id: "b/two", name: "Dos" },
      ],
      defaultModel: "b/two",
    });
    const { deps } = makeDeps({
      inquiryAvailability: availability,
      inquiryProgress: () => Promise.resolve([]),
      inquire: inquiries,
    });
    await show(deps, [entry("a"), entry("b")]);
    openResultsPanelInquiry("a");

    expect(availability).toHaveBeenCalledTimes(1);
    expect(getResultsPanelState().inquiry).toMatchObject({
      models: [
        { id: "b/two", name: "Dos", isDefault: true },
        { id: "a/one", name: "Uno", isDefault: false },
      ],
      selectedModel: "b/two",
      pendingSteps: [],
      pendingStepsAt: 0,
    });

    setResultsPanelInquiryModel("a/one");
    expect(getResultsPanelState().inquiry?.selectedModel).toBe("a/one");
    editResultsPanelInquiry("¿Por qué?");
    await sendResultsPanelInquiry();
    const first = inquiries.mock.calls[0]?.[0] as { model?: string; progressId?: string };
    expect(first.model).toBe("a/one");
    expect(first.progressId).toMatch(/^[A-Za-z0-9-]{16,64}$/);
    expect(getResultsPanelState().inquiry?.turns[0]).toMatchObject({
      steps: [{ kind: "write_answer", state: "ok", durationMs: 800 }],
    });

    editResultsPanelInquiry("¿Y si?");
    await sendResultsPanelInquiry();
    const second = inquiries.mock.calls[1]?.[0] as { model?: string; progressId?: string };
    expect(second.model).toBe("a/one");
    expect(second.progressId).toMatch(/^[A-Za-z0-9-]{16,64}$/);
    expect(second.progressId).not.toBe(first.progressId);

    closeResultsPanelInquiry();
    openResultsPanelInquiry("b");
    expect(getResultsPanelState().inquiry?.selectedModel).toBe("b/two");
  });

  it("polls the live steps every 500 ms and stops at the reply, the error, the closed pane or revoked access", async () => {
    vi.useFakeTimers();
    const pending = deferred<InquiryReply>();
    const live: InquiryStep[] = [{ kind: "read_card", state: "running", durationMs: 120 }];
    const inquiryProgress = vi.fn<() => Promise<readonly InquiryStep[]>>().mockResolvedValue(live);
    const inquiry = vi.fn<AskInquiry>().mockReturnValue(pending.promise);
    const { deps } = makeDeps({
      inquiryAvailability: () => Promise.resolve({ available: true, progress: true }),
      inquiryProgress,
      inquire: inquiry,
    });
    restoreResultsPanel([entry("a")], deps);
    await vi.advanceTimersByTimeAsync(0);
    draft("a", "¿Por qué?");
    const sent = sendResultsPanelInquiry();
    const progressId = (inquiry.mock.calls[0]?.[0] as { progressId?: string }).progressId;
    expect(inquiryProgress).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(500);
    expect(inquiryProgress).toHaveBeenCalledWith(progressId);
    expect(getResultsPanelState().inquiry).toMatchObject({
      pendingSteps: live,
      pendingStepsAt: expect.any(Number),
    });
    expect(getResultsPanelState().inquiry?.pendingStepsAt).toBeGreaterThan(0);
    await vi.advanceTimersByTimeAsync(500);
    expect(inquiryProgress).toHaveBeenCalledTimes(2);

    closeResultsPanelInquiry();
    await vi.advanceTimersByTimeAsync(2000);
    expect(inquiryProgress).toHaveBeenCalledTimes(2);
    pending.resolve({ ...REPLY, steps: [{ kind: "write_answer", state: "ok", durationMs: 500 }] });
    await sent;
    openResultsPanelInquiry("a");
    expect(getResultsPanelState().inquiry?.turns[0]?.steps).toEqual([
      { kind: "write_answer", state: "ok", durationMs: 500 },
    ]);
  });

  it("stops polling when the replacing hub announces no progress", async () => {
    vi.useFakeTimers();
    let announced: InquiryAvailability = { available: true, progress: true };
    const progress = vi.fn<() => Promise<readonly InquiryStep[]>>().mockResolvedValue([]);
    const pending = deferred<InquiryReply>();
    const { deps } = makeDeps({
      inquiryAvailability: () => Promise.resolve(announced),
      inquiryProgress: progress,
      inquire: vi.fn<AskInquiry>().mockReturnValue(pending.promise),
    });
    restoreResultsPanel([entry("a")], deps);
    await vi.advanceTimersByTimeAsync(0);
    draft("a", "¿Por qué?");
    sendResultsPanelInquiry();
    await vi.advanceTimersByTimeAsync(500);
    expect(progress).toHaveBeenCalledTimes(1);

    announced = { available: true, progress: false };
    refreshResultsPanelInquiries();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(2000);
    expect(progress).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops polling when current access is revoked or the question fails", async () => {
    vi.useFakeTimers();
    const progress = vi.fn<() => Promise<readonly InquiryStep[]>>().mockResolvedValue([]);
    const availability = vi
      .fn<() => Promise<InquiryAvailability>>()
      .mockResolvedValueOnce({ available: true, progress: true })
      .mockResolvedValueOnce({ available: false, progress: false });
    const never = deferred<InquiryReply>();
    const { deps } = makeDeps({
      inquiryAvailability: availability,
      inquiryProgress: progress,
      inquire: vi.fn<AskInquiry>().mockReturnValue(never.promise),
    });
    restoreResultsPanel([entry("a")], deps);
    await vi.advanceTimersByTimeAsync(0);
    draft("a", "¿Por qué?");
    sendResultsPanelInquiry();
    await vi.advanceTimersByTimeAsync(500);
    expect(progress).toHaveBeenCalledTimes(1);
    refreshResultsPanelInquiries();
    await vi.advanceTimersByTimeAsync(500);
    expect(getResultsPanelState().canInquire).toBe(false);
    const afterRevoke = progress.mock.calls.length;
    await vi.advanceTimersByTimeAsync(2000);
    expect(progress).toHaveBeenCalledTimes(afterRevoke);
  });

  it("resumes polling the open waiting question when access comes back and leaves a closed card paused", async () => {
    vi.useFakeTimers();
    let available = true;
    const pendingReply = deferred<InquiryReply>();
    const inquiryProgress = vi
      .fn<() => Promise<readonly InquiryStep[]>>()
      .mockResolvedValue([{ kind: "read_card", state: "running", durationMs: 120 }]);
    const inquiry = vi.fn<AskInquiry>().mockReturnValue(pendingReply.promise);
    const { deps } = makeDeps({
      inquiryAvailability: () =>
        Promise.resolve(
          available ? { available: true, progress: true } : { available: false, progress: false }
        ),
      inquiryProgress,
      inquire: inquiry,
    });
    restoreResultsPanel([entry("a")], deps);
    await vi.advanceTimersByTimeAsync(0);
    draft("a", "¿Por qué?");
    const sent = sendResultsPanelInquiry();
    await vi.advanceTimersByTimeAsync(500);
    expect(inquiryProgress).toHaveBeenCalledTimes(1);

    available = false;
    refreshResultsPanelInquiries();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(inquiryProgress).toHaveBeenCalledTimes(1);

    available = true;
    refreshResultsPanelInquiries();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(500);
    expect(inquiryProgress).toHaveBeenCalledTimes(2);

    closeResultsPanelInquiry();
    await vi.advanceTimersByTimeAsync(500);
    expect(inquiryProgress).toHaveBeenCalledTimes(2);
    refreshResultsPanelInquiries();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(inquiryProgress).toHaveBeenCalledTimes(2);

    openResultsPanelInquiry("a");
    await vi.advanceTimersByTimeAsync(500);
    expect(inquiryProgress).toHaveBeenCalledTimes(3);
    pendingReply.resolve(REPLY);
    await sent;
  });

  it("stops polling at an error and ignores a late poll", async () => {
    vi.useFakeTimers();
    const poll = deferred<readonly InquiryStep[]>();
    const progress = vi.fn<() => Promise<readonly InquiryStep[]>>().mockReturnValue(poll.promise);
    const failed = deferred<InquiryReply>();
    const { deps } = makeDeps({
      inquiryAvailability: () => Promise.resolve({ available: true, progress: true }),
      inquiryProgress: progress,
      inquire: vi.fn<AskInquiry>().mockReturnValue(failed.promise),
    });
    restoreResultsPanel([entry("a")], deps);
    await vi.advanceTimersByTimeAsync(0);
    draft("a", "¿Por qué?");
    const sent = sendResultsPanelInquiry();
    await vi.advanceTimersByTimeAsync(500);
    failed.reject({ code: "no_model" });
    await sent;
    const afterError = progress.mock.calls.length;
    poll.resolve([{ kind: "read_card", state: "running", durationMs: 9000 }]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(progress).toHaveBeenCalledTimes(afterError);
    expect(getResultsPanelState().inquiry?.pendingSteps).toEqual([]);
  });

  it("ignores a failed poll and keeps a late poll from overwriting the final steps or another card", async () => {
    vi.useFakeTimers();
    const poll = deferred<readonly InquiryStep[]>();
    const reply = deferred<InquiryReply>();
    const inquiryProgress = vi
      .fn<() => Promise<readonly InquiryStep[]>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockReturnValueOnce(poll.promise)
      .mockResolvedValue([]);
    const inquiry = vi.fn<AskInquiry>().mockReturnValueOnce(reply.promise).mockResolvedValue(REPLY);
    const { deps } = makeDeps({
      inquiryAvailability: () => Promise.resolve({ available: true, progress: true }),
      inquiryProgress,
      inquire: inquiry,
    });
    restoreResultsPanel([entry("a"), entry("b")], deps);
    await vi.advanceTimersByTimeAsync(0);
    draft("a", "¿Por qué?");
    const sent = sendResultsPanelInquiry();
    await vi.advanceTimersByTimeAsync(500);
    expect(getResultsPanelState().inquiry?.pendingSteps).toEqual([]);
    await vi.advanceTimersByTimeAsync(500);
    expect(inquiryProgress).toHaveBeenCalledTimes(2);
    reply.resolve(stepped([{ kind: "write_answer", state: "ok", durationMs: 300 }]));
    await sent;
    poll.resolve([{ kind: "read_card", state: "running", durationMs: 9000 }]);
    await vi.advanceTimersByTimeAsync(500);
    expect(getResultsPanelState().inquiry?.turns[0]?.steps).toEqual([
      { kind: "write_answer", state: "ok", durationMs: 300 },
    ]);
    expect(getResultsPanelState().inquiry?.pendingSteps).toEqual([]);
    closeResultsPanelInquiry();
    openResultsPanelInquiry("b");
    expect(getResultsPanelState().inquiry).toMatchObject({ pendingSteps: [], turns: [] });
  });

  it("keeps the conversation and chosen model after a 409 no_model and retries without switching automatically", async () => {
    const inquiry = vi
      .fn<AskInquiry>()
      .mockResolvedValueOnce(REPLY)
      .mockRejectedValueOnce({ code: "no_model" })
      .mockResolvedValue(REPLY);
    const { deps } = makeDeps({
      inquiryAvailability: () =>
        Promise.resolve({
          available: true,
          progress: false,
          models: [
            { id: "a/one", name: "Uno" },
            { id: "b/two", name: "Dos" },
          ],
          defaultModel: "b/two",
        }),
      inquire: inquiry,
    });
    await show(deps, [entry("a")]);
    openResultsPanelInquiry("a");
    setResultsPanelInquiryModel("a/one");
    draft("a", "¿Por qué?");
    await sendResultsPanelInquiry();
    editResultsPanelInquiry("¿Y si?");
    await sendResultsPanelInquiry();

    expect(getResultsPanelState().inquiry).toMatchObject({
      draft: "",
      selectedModel: "a/one",
      history: [
        { kind: "turn" },
        { kind: "attempt", attempt: { failure: { kind: "other", code: "no_model" } } },
      ],
    });
    expect(getResultsPanelState().inquiry?.turns).toHaveLength(1);
    await retryResultsPanelInquiry();
    expect((inquiry.mock.calls[2]?.[0] as { model?: string }).model).toBe("a/one");
  });

  it("keeps source excerpts and derives steps from an old reply with activity", async () => {
    const reply = {
      threadId: "thread-1",
      answer: "Razón [1].",
      elapsedMs: 1600,
      sources: [
        {
          number: 1,
          title: "Manual sintético",
          url: "https://example.org/manual",
          kind: "specialist" as const,
          excerpt: "Texto literal de la fuente.",
        },
      ],
      activity: [{ tool: "search_rae", query: "uso", outcome: "ok" as const, durationMs: 1400 }],
    };
    const { deps } = makeDeps({ inquire: vi.fn<AskInquiry>().mockResolvedValue(reply) });
    await show(deps, [entry("a")]);
    draft("a", "¿Por qué?");
    await sendResultsPanelInquiry();
    expect(getResultsPanelState().inquiry?.turns[0]).toMatchObject({
      sources: [{ excerpt: "Texto literal de la fuente." }],
      steps: [{ kind: "search_rae", query: "uso", state: "ok", durationMs: 1400 }],
      elapsedMs: 1600,
    });
  });

  it("sends no progressId and polls nothing for an older hub without progress", async () => {
    const inquiry = vi.fn<AskInquiry>().mockResolvedValue(REPLY);
    const inquiryProgress = vi.fn();
    const { deps } = makeDeps({ inquire: inquiry, inquiryProgress });
    await show(deps, [entry("a")]);
    draft("a", "¿Por qué?");
    await sendResultsPanelInquiry();
    expect(inquiry.mock.calls[0]?.[0]).not.toHaveProperty("progressId");
    expect(inquiryProgress).not.toHaveBeenCalled();
    expect(getResultsPanelState().inquiry?.pendingSteps).toEqual([]);
    expect(getResultsPanelState().inquiry?.models).toEqual([]);
  });
  it("requests alternatives only when announced at the moment of asking and keeps the reply alternatives", async () => {
    const alternatives = {
      title: "Otras formas",
      options: [{ intent: "Mantiene el tono.", text: "La tía Bunny estaba ebria." }],
    };
    const inquiry = vi
      .fn<AskInquiry>()
      .mockResolvedValueOnce({ ...REPLY, alternatives })
      .mockResolvedValue({ ...REPLY });
    let announced = true;
    const { deps } = makeDeps({
      inquiryAvailability: () =>
        Promise.resolve({ available: true, progress: false, alternatives: announced }),
      inquire: inquiry,
    });
    await show(deps, [entry("a")]);
    draft("a", "¿Por qué?");
    await sendResultsPanelInquiry();
    expect(inquiry.mock.calls[0]?.[0]).toMatchObject({ alternatives: true });
    expect(getResultsPanelState().inquiry?.turns[0]?.alternatives).toEqual(alternatives);

    announced = false;
    refreshResultsPanelInquiries();
    await flushPromises();
    editResultsPanelInquiry("¿Y si?");
    await sendResultsPanelInquiry();
    expect(inquiry.mock.calls[1]?.[0]).not.toHaveProperty("alternatives");
  });

  it("sends no alternatives to a hub that did not announce them", async () => {
    const inquiry = vi.fn<AskInquiry>().mockResolvedValue(REPLY);
    const { deps } = makeDeps({
      inquiryAvailability: () => Promise.resolve({ available: true, progress: false }),
      inquire: inquiry,
    });
    await show(deps, [entry("a")]);
    draft("a", "¿Por qué?");
    await sendResultsPanelInquiry();
    editResultsPanelInquiry("¿Y si?");
    await sendResultsPanelInquiry();
    expect(inquiry.mock.calls[0]?.[0]).not.toHaveProperty("alternatives");
    expect(inquiry.mock.calls[1]?.[0]).not.toHaveProperty("alternatives");
  });

  it("stops polling a conversation dropped by another note and keeps its late poll away from the new one", async () => {
    vi.useFakeTimers();
    const poll = deferred<readonly InquiryStep[]>();
    const progress = vi.fn<() => Promise<readonly InquiryStep[]>>().mockReturnValue(poll.promise);
    const never = deferred<InquiryReply>();
    const { deps } = makeDeps({
      inquiryAvailability: () => Promise.resolve({ available: true, progress: true }),
      inquiryProgress: progress,
      inquire: vi.fn<AskInquiry>().mockReturnValue(never.promise),
    });
    restoreResultsPanel([entry("a")], deps, { review: "doc-1" });
    await vi.advanceTimersByTimeAsync(0);
    draft("a", "¿Nota uno?");
    sendResultsPanelInquiry();
    await vi.advanceTimersByTimeAsync(500);
    expect(progress).toHaveBeenCalledTimes(1);

    restoreResultsPanel([entry("a")], deps, { review: "doc-2" });
    await vi.advanceTimersByTimeAsync(0);
    const callsAfterChange = progress.mock.calls.length;
    poll.resolve([{ kind: "read_card", state: "running", durationMs: 9000 }]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(progress).toHaveBeenCalledTimes(callsAfterChange);
    openResultsPanelInquiry("a");
    expect(getResultsPanelState().inquiry).toMatchObject({ pendingSteps: [], turns: [] });
  });
});
