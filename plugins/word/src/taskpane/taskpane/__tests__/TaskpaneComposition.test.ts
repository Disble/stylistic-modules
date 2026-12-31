import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A suggestion the wiring passes through untouched; its content is irrelevant here. */
const SUGGESTION: Suggestion = {
  id: "s-1",
  context: "Contexto con texto original.",
  anchor: "texto original",
  suggestedText: "texto sugerido",
  justification: "Mas claro",
  category: "Claridad",
  severity: "medium",
  type: "track-change",
};

/** Doubles of the collaborators whose wiring the composition root is expected to get right. */
const doubles = vi.hoisted(() => ({
  navigateToText: vi.fn(),
  acceptSuggestion: vi.fn(),
  rejectSuggestion: vi.fn(),
  readSuggestionMark: vi.fn(),
  updatePendingSuggestion: vi.fn(),
  ledgerLoad: vi.fn(),
  ledgerSave: vi.fn(),
  diagnosticsOptions: undefined as
    { addinVersion: string; readHost: () => { platform: string; version: string } } | undefined,
  diagnosticsHub: undefined as Hub | undefined,
  readInquiry: vi.fn(),
}));

vi.mock("../../../adapters/word/WordAdapter", () => ({
  WordAdapter: class {
    navigateToText = doubles.navigateToText;
    readSuggestionMark = doubles.readSuggestionMark;
    updatePendingSuggestion = doubles.updatePendingSuggestion;
    putBackPendingSuggestion = vi.fn().mockResolvedValue(true);
    cleanupSuggestionUpdateOperation = vi.fn().mockResolvedValue(undefined);
  },
}));
vi.mock("../../../adapters/word/ledger/WordCustomXmlReviewLedgerAdapter", () => ({
  WordCustomXmlReviewLedgerAdapter: class {
    load = doubles.ledgerLoad;
    save = doubles.ledgerSave;
    clear = vi.fn().mockResolvedValue(undefined);
  },
}));
vi.mock("../../../adapters/word/ledger/WordPendingSuggestionArtifactsAdapter", () => ({
  WordPendingSuggestionArtifactsAdapter: class {
    getPendingSuggestionIds = vi.fn().mockResolvedValue(new Set());
  },
}));
vi.mock("../../../adapters/word/WordInquirySourceAdapter", () => ({
  WordInquirySourceAdapter: class {
    read(card: unknown) {
      return doubles.readInquiry(card);
    }
  },
}));
vi.mock("../../../adapters/hub/HubApplyFailureDiagnosticsAdapter", () => ({
  HubApplyFailureDiagnosticsAdapter: class {
    constructor(hub: Hub, options: typeof doubles.diagnosticsOptions) {
      doubles.diagnosticsHub = hub;
      doubles.diagnosticsOptions = options;
    }
  },
}));
vi.mock("../../../domain/review/ReviewLedgerRecordingResolver", () => ({
  ReviewLedgerRecordingResolver: class {
    acceptSuggestion = doubles.acceptSuggestion;
    rejectSuggestion = doubles.rejectSuggestion;
  },
}));

import { createTaskpaneComposition } from "../taskpane.helpers";
import { CONFLICT_UPDATE_MESSAGE } from "../../../domain/suggestion/SuggestionUpdateWorkflow/SuggestionUpdateWorkflow.constants";
import type { Hub } from "@stylistic/hub-client";
import { ReviewLedger } from "@stylistic/ui";
import type { Suggestion } from "@stylistic/ui";

describe("createTaskpaneComposition", () => {
  beforeEach(() => {
    doubles.navigateToText.mockReset().mockResolvedValue({ status: "navigated" });
    doubles.acceptSuggestion.mockReset().mockResolvedValue({ status: "accepted" });
    doubles.rejectSuggestion.mockReset().mockResolvedValue({ status: "rejected" });
    doubles.diagnosticsOptions = undefined;
    doubles.diagnosticsHub = undefined;
    doubles.readInquiry.mockReset().mockResolvedValue({ paragraphs: [] });
    doubles.readSuggestionMark.mockReset().mockImplementation(async (target: Suggestion) => ({
      present: true,
      proposal: target.suggestedText,
      originalText: target.anchor,
      original: "intact",
    }));
    doubles.updatePendingSuggestion.mockReset().mockResolvedValue(undefined);
    doubles.ledgerLoad.mockReset().mockResolvedValue({ status: "absent" });
    doubles.ledgerSave.mockReset().mockResolvedValue(undefined);
    (globalThis as { Office?: unknown }).Office = {
      context: { diagnostics: { platform: 3, version: "16.0.1" } },
    };
  });

  afterEach(() => {
    delete (globalThis as { Office?: unknown }).Office;
    delete (globalThis as { __ADDIN_VERSION__?: unknown }).__ADDIN_VERSION__;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** Gives the pane the hub's origin and, when `token` is given, the meta tag the hub injects. */
  function servePaneFromHub(token: string | undefined): void {
    vi.stubGlobal("location", { origin: "https://hub.test:41730" });
    vi.stubGlobal("document", {
      querySelector: () => (token === undefined ? null : { getAttribute: () => token }),
    });
  }

  it("builds one hub client against the pane's origin that sends the hub token as a bearer token", async () => {
    servePaneFromHub("pane-token");
    const fetchStub = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ correctionInstructions: null, correctionInstructionsMaxLength: 4000 }),
        {
          status: 200,
        }
      )
    );
    vi.stubGlobal("fetch", fetchStub);
    vi.spyOn(console, "log").mockImplementation(() => {});

    const composition = createTaskpaneComposition();
    await composition.bootstrapRuntime.userCorrectionPreferencesPort.load();

    expect(composition.hubToken).toBe("pane-token");
    const [url, init] = fetchStub.mock.calls[0] as [string, { headers: Record<string, string> }];
    expect(url).toBe("https://hub.test:41730/api/v1/preferences");
    expect(init.headers.Authorization).toBe("Bearer pane-token");
  });

  it("still builds the pane when the hub did not serve it, with no token and requests the hub refuses", async () => {
    servePaneFromHub(undefined);
    const fetchStub = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ detail: "Missing token" }), { status: 401 })
      );
    vi.stubGlobal("fetch", fetchStub);
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});

    const composition = createTaskpaneComposition();

    expect(composition.hubToken).toBeUndefined();
    await expect(
      composition.bootstrapRuntime.userCorrectionPreferencesPort.load()
    ).rejects.toMatchObject({ reason: "unauthenticated" });
    expect(doubles.diagnosticsHub).toBeDefined();
    const [, init] = fetchStub.mock.calls[0] as [string, { headers: Record<string, string> }];
    expect(init.headers).not.toHaveProperty("Authorization");
  });

  it("reports the add-in version of the build and the Office host that diagnostics run on", () => {
    (globalThis as { __ADDIN_VERSION__?: string }).__ADDIN_VERSION__ = "1.3.1";

    createTaskpaneComposition();

    expect(doubles.diagnosticsOptions?.addinVersion).toBe("1.3.1");
    expect(doubles.diagnosticsOptions?.readHost()).toEqual({ platform: "3", version: "16.0.1" });
  });

  it("reports an unknown add-in version when the build did not inject one", () => {
    createTaskpaneComposition();

    expect(doubles.diagnosticsOptions?.addinVersion).toBe("unknown");
  });

  it("gives the cards a navigation that goes through the Word document port", async () => {
    const { bootstrapRuntime } = createTaskpaneComposition();
    const suggestion = SUGGESTION;

    await bootstrapRuntime.cardRendererDeps.navigateToText(suggestion);

    expect(doubles.navigateToText).toHaveBeenCalledWith(suggestion);
  });

  it("gives the cards an inquiry read that goes through the Word inquiry source adapter", async () => {
    const { bootstrapRuntime } = createTaskpaneComposition();

    const inquiries = bootstrapRuntime.cardRendererDeps.inquiries as unknown as {
      readInquiry?: (cardId: string, card: unknown) => Promise<unknown>;
    };
    await inquiries.readInquiry?.("s-1", SUGGESTION);

    expect(doubles.readInquiry).toHaveBeenCalledWith(SUGGESTION);
  });

  it("gives the cards the hub's inquiry availability and progress reads", () => {
    const { bootstrapRuntime } = createTaskpaneComposition();

    const inquiries = bootstrapRuntime.cardRendererDeps.inquiries as unknown as {
      inquiryAvailability?: unknown;
      inquiryProgress?: unknown;
    };
    expect(typeof inquiries.inquiryAvailability).toBe("function");
    expect(typeof inquiries.inquiryProgress).toBe("function");
  });

  it("gives the cards a reject that goes through the recording resolver with the comment", async () => {
    const { bootstrapRuntime } = createTaskpaneComposition();
    const suggestion = SUGGESTION;

    await bootstrapRuntime.cardRendererDeps.rejectSuggestion(suggestion, "no me gusta");

    expect(doubles.rejectSuggestion).toHaveBeenCalledWith(suggestion, "no me gusta");
  });

  it("updates a pending proposal on the queue, coalesces the same click and rejects a different one while it runs", async () => {
    doubles.ledgerLoad.mockResolvedValue({
      status: "loaded",
      snapshot: ReviewLedger.empty()
        .recordAnalysis({
          analysisId: "a1",
          isSelection: false,
          recordedAt: "2026-12-30T10:00:00.000Z",
          suggestions: [SUGGESTION],
          failures: [],
        })
        .toSnapshot(),
    });
    const pending = Promise.resolve();
    doubles.updatePendingSuggestion.mockReturnValueOnce(pending);
    const { bootstrapRuntime } = createTaskpaneComposition();
    const update = bootstrapRuntime.cardRendererDeps.updateSuggestion!;

    const first = update(SUGGESTION, "nuevo", "author");
    const second = update(SUGGESTION, "nuevo", "author");
    const otherText = update(SUGGESTION, "otro", "author");
    const otherOrigin = update(SUGGESTION, "nuevo", "alternative");

    expect(second).toBe(first);
    await expect(otherText).resolves.toEqual({ status: "failed" });
    await expect(otherOrigin).resolves.toEqual({ status: "failed" });
    await expect(first).resolves.toEqual({ status: "updated" });
    expect(doubles.updatePendingSuggestion).toHaveBeenCalledOnce();
  });

  it("reports a failed update when the host reading throws", async () => {
    doubles.ledgerLoad.mockResolvedValue({
      status: "loaded",
      snapshot: ReviewLedger.empty()
        .recordAnalysis({
          analysisId: "a1",
          isSelection: false,
          recordedAt: "2026-12-30T10:00:00.000Z",
          suggestions: [SUGGESTION],
          failures: [],
        })
        .toSnapshot(),
    });
    doubles.readSuggestionMark.mockRejectedValueOnce(new Error("host busy"));
    const { bootstrapRuntime } = createTaskpaneComposition();

    await expect(
      bootstrapRuntime.cardRendererDeps.updateSuggestion!(SUGGESTION, "nuevo", "author")
    ).resolves.toEqual({ status: "failed" });
  });

  it("does not write the mark or announce success when the checkpoint save fails", async () => {
    doubles.ledgerLoad.mockResolvedValue({
      status: "loaded",
      snapshot: ReviewLedger.empty()
        .recordAnalysis({
          analysisId: "a1",
          isSelection: false,
          recordedAt: "2026-12-30T10:00:00.000Z",
          suggestions: [SUGGESTION],
          failures: [],
        })
        .toSnapshot(),
    });
    doubles.ledgerSave.mockRejectedValueOnce(new Error("host busy"));
    const { bootstrapRuntime, reviewLedgerRepository } = createTaskpaneComposition();

    await expect(
      bootstrapRuntime.cardRendererDeps.updateSuggestion!(SUGGESTION, "turquesa", "author")
    ).resolves.toEqual({ status: "failed" });
    expect(doubles.updatePendingSuggestion).not.toHaveBeenCalled();
    const entry = await reviewLedgerRepository.entry(SUGGESTION.id);
    expect(entry?.suggestion.suggestedText).toBe("texto sugerido");
    expect(entry).not.toHaveProperty("update");
  });

  it("reports failure and preserves the recovery checkpoint when final persistence fails", async () => {
    doubles.ledgerLoad.mockResolvedValue({
      status: "loaded",
      snapshot: ReviewLedger.empty()
        .recordAnalysis({
          analysisId: "a1",
          isSelection: false,
          recordedAt: "2026-12-30T10:00:00.000Z",
          suggestions: [SUGGESTION],
          failures: [],
        })
        .toSnapshot(),
    });
    let saves = 0;
    doubles.ledgerSave.mockImplementation(async () => {
      saves += 1;
      if (saves === 2) throw new Error("host busy");
    });
    const { bootstrapRuntime, reviewLedgerRepository } = createTaskpaneComposition();

    await expect(
      bootstrapRuntime.cardRendererDeps.updateSuggestion!(SUGGESTION, "turquesa", "author")
    ).resolves.toEqual({ status: "failed" });
    expect(doubles.updatePendingSuggestion).toHaveBeenCalledOnce();
    const entry = await reviewLedgerRepository.entry(SUGGESTION.id);
    expect(entry?.suggestion.suggestedText).toBe("texto sugerido");
    expect(entry?.update).toEqual({ from: "texto sugerido", to: "turquesa" });
  });

  it("propagates the guard conflict error shape unchanged and adopts the known document proposal", async () => {
    const stale = { ...SUGGESTION, suggestedText: "celeste" };
    doubles.ledgerLoad.mockResolvedValue({
      status: "loaded",
      snapshot: ReviewLedger.empty()
        .recordAnalysis({
          analysisId: "a1",
          isSelection: false,
          recordedAt: "2026-12-30T10:00:00.000Z",
          suggestions: [stale],
          failures: [],
        })
        .startUpdate(SUGGESTION.id, "celeste", "turquesa", "author")
        .finishUpdate(SUGGESTION.id)
        .toSnapshot(),
    });
    doubles.readSuggestionMark.mockResolvedValueOnce({
      present: true,
      proposal: "celeste",
      originalText: SUGGESTION.anchor,
      original: "intact",
    });
    const { bootstrapRuntime, reviewLedgerRepository } = createTaskpaneComposition();

    const failure = await bootstrapRuntime.cardRendererDeps
      .acceptSuggestion({ ...SUGGESTION, suggestedText: "turquesa" }, "comentario")
      .catch((error: unknown) => error);

    expect(failure).toMatchObject({
      message: CONFLICT_UPDATE_MESSAGE,
      status: "conflict",
      text: "celeste",
    });
    expect(doubles.acceptSuggestion).not.toHaveBeenCalled();
    expect(doubles.rejectSuggestion).not.toHaveBeenCalled();
    expect((await reviewLedgerRepository.entry(SUGGESTION.id))?.suggestion.suggestedText).toBe(
      "celeste"
    );
  });
  it("refuses a changed-original resolution without adoption or resolving", async () => {
    const stale = { ...SUGGESTION, suggestedText: "celeste" };
    doubles.ledgerLoad.mockResolvedValue({
      status: "loaded",
      snapshot: ReviewLedger.empty()
        .recordAnalysis({
          analysisId: "a1",
          isSelection: false,
          recordedAt: "2026-12-30T10:00:00.000Z",
          suggestions: [stale],
          failures: [],
        })
        .startUpdate(SUGGESTION.id, "celeste", "turquesa", "author")
        .finishUpdate(SUGGESTION.id)
        .toSnapshot(),
    });
    doubles.readSuggestionMark.mockResolvedValueOnce({
      present: true,
      proposal: "turquesa",
      originalText: "gris",
      original: "intact",
    });
    const { bootstrapRuntime, reviewLedgerRepository } = createTaskpaneComposition();

    const failure = await bootstrapRuntime.cardRendererDeps
      .acceptSuggestion({ ...SUGGESTION, suggestedText: "turquesa" }, "comentario")
      .catch((error: unknown) => error);

    expect(failure).toMatchObject({
      message: CONFLICT_UPDATE_MESSAGE,
      status: "conflict",
    });
    expect(failure).not.toHaveProperty("text");
    expect(doubles.acceptSuggestion).not.toHaveBeenCalled();
    expect(doubles.rejectSuggestion).not.toHaveBeenCalled();
    expect(doubles.ledgerSave).not.toHaveBeenCalled();
    expect((await reviewLedgerRepository.entry(SUGGESTION.id))?.suggestion.suggestedText).toBe(
      "turquesa"
    );
  });
});
