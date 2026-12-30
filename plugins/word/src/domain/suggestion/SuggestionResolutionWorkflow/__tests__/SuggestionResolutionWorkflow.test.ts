import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IFeedbackPort, IDocumentPort } from "../../../ports";
import type { Suggestion, SuggestionActionResult } from "@stylistic/ui";
import { SuggestionResolutionWorkflow } from "../SuggestionResolutionWorkflow";

/** Builds a suggestion fixture, overridable per test. */
function makeSuggestion(overrides: Partial<Suggestion> = {}): Suggestion {
  return {
    id: "s-1",
    context: "Contexto con texto original.",
    anchor: "texto original",
    suggestedText: "texto sugerido",
    justification: "Mas claro",
    category: "Claridad",
    severity: "medium",
    type: "track-change",
    ...overrides,
  };
}

/** Builds a suggestion action result, overridable per test. */
function makeActionResult(overrides: Partial<SuggestionActionResult> = {}): SuggestionActionResult {
  return {
    status: "accepted",
    trackedChangesAffected: 1,
    commentDeleted: true,
    pendingAfter: {
      pendingStylisticArtifacts: 1,
      hasPendingStylisticArtifacts: true,
      trackChangesActive: true,
    },
    documentState: "pending-review",
    ...overrides,
  };
}

describe("SuggestionResolutionWorkflow", () => {
  let documentPort: IDocumentPort;
  let feedbackPort: IFeedbackPort;
  let workflow: SuggestionResolutionWorkflow;
  const documentUuid = "11111111-1111-4111-8111-111111111111";

  beforeEach(() => {
    documentPort = {
      getTextToAnalyze: vi.fn(),
      getDocumentUuid: vi.fn().mockResolvedValue(documentUuid),
      applySuggestions: vi.fn(),
      getCleanupPreview: vi.fn(),
      cleanupResolvedComments: vi.fn(),
      acceptSuggestion: vi.fn(),
      rejectSuggestion: vi.fn(),
      getDocumentReviewState: vi.fn(),
      disableTrackChanges: vi.fn(),
      navigateToText: vi.fn(),
    } as unknown as IDocumentPort;

    feedbackPort = {
      sendFeedback: vi.fn().mockResolvedValue(undefined),
    };

    workflow = new SuggestionResolutionWorkflow(documentPort, feedbackPort);
  });

  it("returns sent feedback status for accepted suggestions and dispatches positive feedback", async () => {
    const suggestion = makeSuggestion();
    vi.mocked(documentPort.acceptSuggestion).mockResolvedValue(
      makeActionResult({ status: "accepted" })
    );

    const result = await workflow.acceptSuggestion(suggestion, "Muy buen cambio");

    expect(result.feedbackStatus).toBe("sent");
    expect(feedbackPort.sendFeedback).toHaveBeenCalledWith({
      suggestionId: suggestion.id,
      action: "accept",
      comment: "Muy buen cambio",
    });
  });

  it("still dispatches feedback for accepted terminal results", async () => {
    const suggestion = makeSuggestion();
    vi.mocked(documentPort.acceptSuggestion).mockResolvedValue(
      makeActionResult({
        status: "accepted",
      })
    );

    const result = await workflow.acceptSuggestion(suggestion);

    expect(result.feedbackStatus).toBe("sent");
    expect(feedbackPort.sendFeedback).toHaveBeenCalledOnce();
  });

  it("returns sent feedback status for rejected suggestions and dispatches negative feedback", async () => {
    const suggestion = makeSuggestion();
    vi.mocked(documentPort.rejectSuggestion).mockResolvedValue(
      makeActionResult({ status: "rejected" })
    );

    const result = await workflow.rejectSuggestion(suggestion);

    expect(result.feedbackStatus).toBe("sent");
    expect(feedbackPort.sendFeedback).toHaveBeenCalledWith({
      suggestionId: suggestion.id,
      action: "reject",
    });
  });

  it("skips feedback for cc-not-found terminal results", async () => {
    vi.mocked(documentPort.acceptSuggestion).mockResolvedValue(
      makeActionResult({
        status: "cc-not-found",
        trackedChangesAffected: 0,
        commentDeleted: false,
      })
    );

    const result = await workflow.acceptSuggestion(makeSuggestion());

    expect(result.feedbackStatus).toBe("skipped");
    expect(feedbackPort.sendFeedback).not.toHaveBeenCalled();
  });

  it("skips feedback for generic error results", async () => {
    vi.mocked(documentPort.rejectSuggestion).mockResolvedValue(
      makeActionResult({
        status: "error",
        trackedChangesAffected: 0,
        commentDeleted: false,
        error: "El documento está protegido",
      })
    );

    const result = await workflow.rejectSuggestion(makeSuggestion());

    expect(result.feedbackStatus).toBe("skipped");
    expect(feedbackPort.sendFeedback).not.toHaveBeenCalled();
  });

  it("skips feedback for unobservable results", async () => {
    vi.mocked(documentPort.acceptSuggestion).mockResolvedValue(
      makeActionResult({
        status: "unobservable",
        trackedChangesAffected: 0,
        commentDeleted: false,
        error: "Word no expuso suficientes tracked changes para confirmar la resolución.",
      })
    );

    const result = await workflow.acceptSuggestion(makeSuggestion());

    expect(result.feedbackStatus).toBe("skipped");
    expect(feedbackPort.sendFeedback).not.toHaveBeenCalled();
  });

  it("skips feedback for identity-lost results", async () => {
    vi.mocked(documentPort.acceptSuggestion).mockResolvedValue(
      makeActionResult({
        status: "identity-lost",
        trackedChangesAffected: 0,
        commentDeleted: false,
        error: "La metadata operational-wrapper de la sugerencia está incompleta o corrupta.",
      })
    );

    const result = await workflow.acceptSuggestion(makeSuggestion());

    expect(result.feedbackStatus).toBe("skipped");
    expect(feedbackPort.sendFeedback).not.toHaveBeenCalled();
  });

  it("skips feedback for ambiguous-location results", async () => {
    vi.mocked(documentPort.acceptSuggestion).mockResolvedValue(
      makeActionResult({
        status: "ambiguous-location",
        trackedChangesAffected: 0,
        commentDeleted: false,
        error: "La ubicacion de la sugerencia es ambigua.",
      })
    );

    const result = await workflow.acceptSuggestion(makeSuggestion());

    expect(result.feedbackStatus).toBe("skipped");
    expect(feedbackPort.sendFeedback).not.toHaveBeenCalled();
  });

  it("skips feedback for mixed-group results", async () => {
    vi.mocked(documentPort.rejectSuggestion).mockResolvedValue(
      makeActionResult({
        status: "mixed-group",
        trackedChangesAffected: 0,
        commentDeleted: false,
        error: "El grupo tiene decisiones mixtas.",
      })
    );

    const result = await workflow.rejectSuggestion(makeSuggestion());

    expect(result.feedbackStatus).toBe("skipped");
    expect(feedbackPort.sendFeedback).not.toHaveBeenCalled();
  });

  it("returns failed feedback status when the feedback port throws synchronously", async () => {
    vi.mocked(documentPort.acceptSuggestion).mockResolvedValue(
      makeActionResult({ status: "accepted" })
    );
    feedbackPort = {
      sendFeedback: vi.fn(() => {
        throw new Error("sync failure");
      }),
    };
    workflow = new SuggestionResolutionWorkflow(documentPort, feedbackPort);

    const result = await workflow.acceptSuggestion(makeSuggestion());

    expect(result.feedbackStatus).toBe("failed");
  });

  it("keeps the sent status and swallows an asynchronous feedback rejection", async () => {
    vi.mocked(documentPort.acceptSuggestion).mockResolvedValue(
      makeActionResult({ status: "accepted" })
    );
    const rejection = vi.fn().mockRejectedValue(new Error("hub down"));
    workflow = new SuggestionResolutionWorkflow(documentPort, { sendFeedback: rejection });

    const result = await workflow.acceptSuggestion(makeSuggestion());
    await Promise.resolve();

    expect(result.feedbackStatus).toBe("sent");
    expect(rejection).toHaveBeenCalledOnce();
  });

  it("sends feedback by suggestion id without reading the document identity", async () => {
    vi.mocked(documentPort.acceptSuggestion).mockResolvedValue(
      makeActionResult({ status: "accepted" })
    );
    vi.mocked(documentPort.getDocumentUuid).mockRejectedValue(new Error("settings unavailable"));

    const result = await workflow.acceptSuggestion(makeSuggestion());

    expect(result.feedbackStatus).toBe("sent");
    expect(documentPort.getDocumentUuid).not.toHaveBeenCalled();
    expect(feedbackPort.sendFeedback).toHaveBeenCalledOnce();
  });
});

describe("SuggestionResolutionWorkflow proposal feedback", () => {
  /** Builds a workflow over a resolved document, returning the feedback spy. */
  function setupWithProvider(
    provider: (
      id: string
    ) => Promise<{ text: string; origin: "alternative" | "author" } | undefined>
  ) {
    const documentPort = {
      acceptSuggestion: vi.fn().mockResolvedValue(makeActionResult()),
      rejectSuggestion: vi.fn().mockResolvedValue(makeActionResult({ status: "rejected" })),
    } as unknown as IDocumentPort;
    const sendFeedback = vi.fn().mockResolvedValue(undefined);
    const workflow = new SuggestionResolutionWorkflow(documentPort, { sendFeedback }, provider);
    return { workflow, sendFeedback };
  }

  it("passes the proposal on accept and reject when the entry has one", async () => {
    const { workflow, sendFeedback } = setupWithProvider(async () => ({
      text: "turquesa",
      origin: "alternative",
    }));
    const suggestion = makeSuggestion();

    await workflow.acceptSuggestion(suggestion, "Bien");
    await workflow.rejectSuggestion(suggestion);

    expect(sendFeedback).toHaveBeenNthCalledWith(1, {
      suggestionId: suggestion.id,
      action: "accept",
      comment: "Bien",
      proposal: { text: "turquesa", origin: "alternative" },
    });
    expect(sendFeedback).toHaveBeenNthCalledWith(2, {
      suggestionId: suggestion.id,
      action: "reject",
      proposal: { text: "turquesa", origin: "alternative" },
    });
  });

  it("omits the proposal when the entry has none or the read fails, and still sends", async () => {
    const provider = vi
      .fn()
      .mockRejectedValueOnce(new Error("ledger down"))
      .mockResolvedValueOnce(undefined);
    const { workflow, sendFeedback } = setupWithProvider(provider);
    const suggestion = makeSuggestion();

    await workflow.acceptSuggestion(suggestion);
    await workflow.rejectSuggestion(suggestion);

    expect(sendFeedback).toHaveBeenCalledTimes(2);
    expect(sendFeedback.mock.calls[0]?.[0]).toEqual({
      suggestionId: suggestion.id,
      action: "accept",
    });
    expect(sendFeedback.mock.calls[1]?.[0]).toEqual({
      suggestionId: suggestion.id,
      action: "reject",
    });
  });
});
