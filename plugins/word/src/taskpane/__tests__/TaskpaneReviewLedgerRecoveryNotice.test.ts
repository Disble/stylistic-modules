import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ReviewLedger } from "@stylistic/ui";
import type { ReviewLedgerSnapshot } from "@stylistic/ui";
import {
  createOffice,
  createTaskpaneDocument,
  getTaskpaneMocks,
  getTaskpaneReactMocks,
  makeSuggestion,
  resetTaskpaneHarness,
  teardownTaskpaneHarness,
} from "./TaskpaneTestHelper";
import {
  flushTaskpaneWork,
  getRenderedAppProps,
  importTaskpaneRuntime,
} from "./TaskpaneRuntimeTestHelper";

describe("taskpane incomplete update recovery", () => {
  const mocks = getTaskpaneMocks();
  const reactMocks = getTaskpaneReactMocks();

  beforeEach(() => {
    resetTaskpaneHarness();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    teardownTaskpaneHarness();
  });

  /** Installs Office globals for one taskpane session. */
  function installOffice(): void {
    const harness = createOffice();
    (globalThis as any).document = createTaskpaneDocument();
    (globalThis as any).Office = harness.office;
    (globalThis as any).triggerReady = harness.triggerReady;
  }

  /** Opens the pane and waits for bootstrap restore work. */
  async function openTaskpane() {
    installOffice();
    const runtime = await importTaskpaneRuntime();
    (globalThis as any).triggerReady({ host: "Word" });
    await flushTaskpaneWork(40);
    return { ...runtime, appProps: getRenderedAppProps(reactMocks) };
  }

  it("shows the recovery conflict notice once and keeps the entry closed on reopen", async () => {
    const snapshot = ReviewLedger.empty()
      .recordAnalysis({
        analysisId: "a1",
        isSelection: false,
        recordedAt: "2026-12-08T09:00:00.000Z",
        suggestions: [makeSuggestion({ id: "s-1", suggestedText: "celeste" })],
        failures: [],
      })
      .startUpdate("s-1", "celeste", "turquesa", "author")
      .toSnapshot();
    mocks.ledgerLoad.mockResolvedValue({ status: "loaded", snapshot });
    mocks.readSuggestionMark.mockResolvedValue({ present: false, original: "unknown" });
    mocks.getPendingSuggestionIds.mockResolvedValue(new Set());

    const first = await openTaskpane();

    expect(first.getTaskpaneShellState().status).toMatchObject({
      message: "El texto cambió en el documento. No se modificó nada.",
      type: "error",
      visible: true,
    });
    expect(mocks.cleanupSuggestionUpdateOperation).not.toHaveBeenCalled();
    expect(mocks.feedbackSendFeedback).not.toHaveBeenCalled();
    const saved = mocks.ledgerSave.mock.calls[0]?.[0] as ReviewLedgerSnapshot;
    expect(saved.entries[0]?.review).toEqual({ kind: "closed", status: "proposal-conflict" });
    expect(saved.entries[0]).not.toHaveProperty("update");
    expect(first.getResultsPanelState().cards[0]).toMatchObject({
      cardGroup: "processed",
      hideActions: true,
    });

    teardownTaskpaneHarness();
    resetTaskpaneHarness();
    mocks.ledgerLoad.mockResolvedValue({ status: "loaded", snapshot: saved });
    mocks.getPendingSuggestionIds.mockResolvedValue(new Set());

    const second = await openTaskpane();

    expect(second.getTaskpaneShellState().status.visible).toBe(false);
    expect(mocks.readSuggestionMark).not.toHaveBeenCalled();
    expect(mocks.ledgerSave).not.toHaveBeenCalled();
    expect(second.getResultsPanelState().cards[0]).toMatchObject({
      cardGroup: "processed",
      hideActions: true,
    });
  });
});
