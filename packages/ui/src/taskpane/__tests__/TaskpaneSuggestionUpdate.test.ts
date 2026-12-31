import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProposalOrigin, UpdateOutcome } from "@stylistic/core";
import type { LedgerEntry } from "../../domain/review/ReviewLedger";
import type { ResultsPanelDeps } from "../SuggestionCardRenderer";
import {
  acceptResultsPanelSuggestion,
  cancelResultsPanelSuggestionEdit,
  editResultsPanelSuggestion,
  getResultsPanelState,
  openResultsPanelInquiry,
  resetResultsPanelState,
  restoreResultsPanel,
  restoreResultsPanelSuggestion,
  saveResultsPanelSuggestion,
  setResultsPanelSuggestionDraft,
  useResultsPanelAlternative,
} from "../ResultsPanelStore";
import { getTaskpaneShellState, resetTaskpaneShellState } from "../TaskpaneShellStore";
import { flushPromises } from "./HookRuntimeTestHelper";
import { makeSuggestion } from "./TaskpaneTestHelper";

/** A pending ledger entry. */
function entry(
  id: string,
  overrides: Parameters<typeof makeSuggestion>[0] = {},
  extra: Partial<LedgerEntry> = {}
): LedgerEntry {
  return {
    analysisId: "analysis-1",
    recordedAt: "2026-12-09T10:00:00.000Z",
    isSelection: false,
    suggestion: makeSuggestion({ id, suggestedText: "celeste", ...overrides }),
    review: { kind: "pending" },
    ...extra,
  };
}

/** Panel dependencies with a fake host update and optional doubles. */
function makeDeps(overrides: Partial<ResultsPanelDeps> = {}): ResultsPanelDeps {
  return {
    navigateToText: vi.fn().mockResolvedValue({ status: "navigated" }),
    acceptSuggestion: vi.fn().mockResolvedValue({
      status: "accepted",
      trackedChangesAffected: 0,
      commentDeleted: false,
      pendingAfter: {
        pendingStylisticArtifacts: 0,
        hasPendingStylisticArtifacts: false,
        trackChangesActive: false,
      },
      documentState: "idle",
      feedbackStatus: "skipped",
      taskpaneState: {
        documentState: "idle",
        showDisableTrackChangesCta: false,
        showCleanupSection: false,
      },
    }),
    rejectSuggestion: vi.fn(),
    discardSuggestions: vi.fn(),
    reinstateSuggestions: vi.fn(),
    updateSuggestion: vi.fn().mockResolvedValue({ status: "updated" }),
    ...overrides,
  };
}

/** Finds one card of the panel. */
function cardOf(id: string) {
  const found = getResultsPanelState().cards.find((card) => card.suggestion.id === id);
  if (!found) throw new Error(`Missing card ${id}`);
  return found;
}

describe("changing the pending proposal from the panel", () => {
  beforeEach(() => {
    resetResultsPanelState();
    resetTaskpaneShellState();
  });

  afterEach(async () => {
    await flushPromises();
    resetResultsPanelState();
    resetTaskpaneShellState();
  });

  it("offers updates only when the host has updateSuggestion and the card is a pending placed track-change", () => {
    restoreResultsPanel([entry("a")], makeDeps({ updateSuggestion: undefined }));
    expect(getResultsPanelState().canUpdate).toBe(false);
    editResultsPanelSuggestion("a");
    expect(cardOf("a").editOpen).toBeUndefined();

    restoreResultsPanel(
      [
        entry("a"),
        entry("c", { type: "comment-only" }),
        entry("f", {}, { review: { kind: "apply-failed", reason: "not-found", message: "x" } }),
      ],
      makeDeps()
    );
    expect(getResultsPanelState().canUpdate).toBe(true);
    editResultsPanelSuggestion("c");
    editResultsPanelSuggestion("f");
    expect(cardOf("c").editOpen).toBeUndefined();
    expect(cardOf("f").editOpen).toBeUndefined();
    editResultsPanelSuggestion("a");
    expect(cardOf("a")).toMatchObject({
      editOpen: true,
      editText: "celeste",
      editOrigin: "author",
    });
  });

  it("saves the pending proposal keeping the card in place, restores the initial one and leaves other cards alone", async () => {
    const calls: unknown[][] = [];
    const update = vi.fn(async (target, text, origin) => {
      calls.push([target.suggestedText, text, origin]);
      return { status: "updated" } as UpdateOutcome;
    });
    restoreResultsPanel([entry("a"), entry("b")], makeDeps({ updateSuggestion: update }));
    editResultsPanelSuggestion("a");
    setResultsPanelSuggestionDraft("a", "turquesa");
    await saveResultsPanelSuggestion("a");

    expect(calls).toEqual([["celeste", "turquesa", "author"]]);
    expect(getResultsPanelState().cards.map((card) => card.suggestion.id)).toEqual(["a", "b"]);
    expect(cardOf("a")).toMatchObject({
      cardGroup: "active",
      state: "pending",
      initialText: "celeste",
      updateAnnouncement: "Propuesta guardada. La sugerencia sigue pendiente.",
      suggestion: { id: "a", suggestedText: "turquesa" },
    });
    expect(cardOf("b").suggestion.suggestedText).toBe("celeste");

    await restoreResultsPanelSuggestion("a");
    expect(calls[1]).toEqual(["turquesa", "celeste", "author"]);
    expect(cardOf("a")).toMatchObject({
      suggestion: { suggestedText: "celeste" },
      updateAnnouncement: "Propuesta inicial restaurada. La sugerencia sigue pendiente.",
    });
    expect(cardOf("a")).not.toHaveProperty("initialText");
  });

  it("only closes the field for the same text and never saves a blank one", async () => {
    const update = vi.fn().mockResolvedValue({ status: "updated" });
    restoreResultsPanel([entry("a")], makeDeps({ updateSuggestion: update }));
    editResultsPanelSuggestion("a");
    await saveResultsPanelSuggestion("a");
    expect(update).not.toHaveBeenCalled();
    expect(cardOf("a").editOpen).toBe(false);
    expect(cardOf("a")).not.toHaveProperty("updateAnnouncement");

    editResultsPanelSuggestion("a");
    setResultsPanelSuggestionDraft("a", "   ");
    await saveResultsPanelSuggestion("a");
    expect(update).not.toHaveBeenCalled();
    expect(cardOf("a")).toMatchObject({ editOpen: true, editText: "   " });
  });

  it("cancels the edit, keeps the proposal and announces it", () => {
    restoreResultsPanel([entry("a")], makeDeps());
    editResultsPanelSuggestion("a");
    setResultsPanelSuggestionDraft("a", "turquesa");
    cancelResultsPanelSuggestionEdit("a");
    expect(cardOf("a")).toMatchObject({
      editOpen: false,
      suggestion: { suggestedText: "celeste" },
      updateAnnouncement: "Edición cancelada. Se conserva la propuesta anterior.",
    });
    expect(cardOf("a")).not.toHaveProperty("initialText");
  });

  it("runs one update at a time, ignores double clicks and shares the accept and reject queue", async () => {
    let resolve!: (outcome: UpdateOutcome) => void;
    const pending = new Promise<UpdateOutcome>((done) => {
      resolve = done;
    });
    const update = vi.fn(() => pending);
    const deps = makeDeps({ updateSuggestion: update });
    restoreResultsPanel([entry("a"), entry("b")], deps);
    editResultsPanelSuggestion("a");
    setResultsPanelSuggestionDraft("a", "turquesa");
    const first = saveResultsPanelSuggestion("a");
    const second = saveResultsPanelSuggestion("a");
    await flushPromises();
    expect(update).toHaveBeenCalledTimes(1);
    expect(cardOf("a").isUpdating).toBe(true);

    const accepted = acceptResultsPanelSuggestion("b");
    await flushPromises();
    expect(deps.acceptSuggestion).not.toHaveBeenCalled();
    resolve({ status: "updated" });
    await Promise.all([first, second, accepted]);
    expect(update).toHaveBeenCalledTimes(1);
    expect(deps.acceptSuggestion).toHaveBeenCalledTimes(1);
  });

  it("keeps the field and what the author wrote on a failure, for saving and restoring", async () => {
    const update = vi
      .fn()
      .mockResolvedValueOnce({ status: "failed" })
      .mockResolvedValueOnce({ status: "updated" })
      .mockResolvedValueOnce({ status: "failed" });
    restoreResultsPanel([entry("a")], makeDeps({ updateSuggestion: update }));
    editResultsPanelSuggestion("a");
    setResultsPanelSuggestionDraft("a", "turquesa");
    await saveResultsPanelSuggestion("a");
    expect(cardOf("a")).toMatchObject({
      editOpen: true,
      editText: "turquesa",
      updateProblem: "failed",
      suggestion: { suggestedText: "celeste" },
    });
    expect(cardOf("a").updateAnnouncement).toBeUndefined();

    setResultsPanelSuggestionDraft("a", "turquesa");
    await saveResultsPanelSuggestion("a");
    await restoreResultsPanelSuggestion("a");
    expect(cardOf("a")).toMatchObject({
      updateProblem: "failed",
      initialText: "celeste",
      suggestion: { suggestedText: "turquesa" },
    });
  });

  it("takes on a conflict only a known proposal, keeps the written field and forgets a restored initial one", async () => {
    const update = vi
      .fn()
      .mockResolvedValueOnce({ status: "conflict", text: "turquesa" })
      .mockResolvedValueOnce({ status: "conflict", text: "desconocido" })
      .mockResolvedValueOnce({ status: "conflict", text: "celeste" });
    restoreResultsPanel([entry("a")], makeDeps({ updateSuggestion: update }));
    editResultsPanelSuggestion("a");
    setResultsPanelSuggestionDraft("a", "turquesa");
    await saveResultsPanelSuggestion("a");
    expect(cardOf("a")).toMatchObject({
      editOpen: true,
      editText: "turquesa",
      updateProblem: "conflict",
      initialText: "celeste",
      suggestion: { suggestedText: "turquesa" },
    });
    setResultsPanelSuggestionDraft("a", "final");
    await saveResultsPanelSuggestion("a");
    expect(cardOf("a")).toMatchObject({
      editText: "final",
      suggestion: { suggestedText: "turquesa" },
    });
    setResultsPanelSuggestionDraft("a", "otra");
    await saveResultsPanelSuggestion("a");
    expect(cardOf("a")).toMatchObject({
      editText: "otra",
      suggestion: { suggestedText: "celeste" },
      updateProblem: "conflict",
    });
    expect(cardOf("a")).not.toHaveProperty("initialText");
  });

  it("keeps saved origin alternative when editing later and clears it when back to the initial text", async () => {
    const calls: unknown[][] = [];
    const update = vi.fn(async (_target, text: string, origin: ProposalOrigin) => {
      calls.push([text, origin]);
      return { status: "updated" } as UpdateOutcome;
    });
    const deps = makeDeps({
      updateSuggestion: update,
      inquiries: { canInquire: vi.fn().mockResolvedValue(true), inquire: vi.fn() },
    });
    restoreResultsPanel([entry("a")], deps);
    await flushPromises();
    openResultsPanelInquiry("a");
    useResultsPanelAlternative("a", "turquesa");
    expect(getResultsPanelState().inquiry).toBeUndefined();
    expect(cardOf("a")).toMatchObject({
      editOpen: true,
      editText: "turquesa",
      editOrigin: "alternative",
    });
    setResultsPanelSuggestionDraft("a", "turquesa revisada");
    await saveResultsPanelSuggestion("a");
    expect(cardOf("a")).toMatchObject({ initialText: "celeste", origin: "alternative" });

    editResultsPanelSuggestion("a");
    expect(cardOf("a")).toMatchObject({ editOrigin: "alternative", editText: "turquesa revisada" });
    setResultsPanelSuggestionDraft("a", "otra mas");
    await saveResultsPanelSuggestion("a");
    await restoreResultsPanelSuggestion("a");
    expect(cardOf("a")).not.toHaveProperty("initialText");
    expect(cardOf("a")).not.toHaveProperty("origin");
    editResultsPanelSuggestion("a");
    expect(cardOf("a").editOrigin).toBe("author");
    expect(calls).toEqual([
      ["turquesa revisada", "alternative"],
      ["otra mas", "alternative"],
      ["celeste", "author"],
    ]);
  });
});

describe("resolution conflicts from the host guard", () => {
  beforeEach(() => {
    resetResultsPanelState();
    resetTaskpaneShellState();
  });

  afterEach(async () => {
    await flushPromises();
    resetResultsPanelState();
    resetTaskpaneShellState();
  });

  it("keeps the card pending and adopts a known restore-to-initial proposal, syncing the inquiry before the next accept", async () => {
    const accepted: string[] = [];
    const acceptSuggestion = vi
      .fn()
      .mockRejectedValueOnce(
        Object.assign(new Error("El texto cambió en el documento. No se modificó nada."), {
          status: "conflict",
          text: "celeste",
        })
      )
      .mockImplementationOnce(async (target) => {
        accepted.push(target.suggestedText);
        return makeDeps().acceptSuggestion(target, undefined);
      });
    const deps = makeDeps({
      acceptSuggestion,
      inquiries: { canInquire: vi.fn().mockResolvedValue(true), inquire: vi.fn() },
    });
    restoreResultsPanel(
      [
        entry(
          "a",
          { suggestedText: "turquesa" },
          { initialText: "celeste", origin: "alternative" }
        ),
      ],
      deps,
      { review: "doc-1" }
    );
    await flushPromises();
    openResultsPanelInquiry("a");

    await acceptResultsPanelSuggestion("a");

    expect(cardOf("a")).toMatchObject({
      cardGroup: "active",
      hideActions: false,
      isResolving: false,
      state: "pending",
      updateProblem: "conflict",
      suggestion: { suggestedText: "celeste" },
    });
    expect(cardOf("a")).not.toHaveProperty("initialText");
    expect(cardOf("a")).not.toHaveProperty("origin");
    expect(getResultsPanelState().inquiry?.card.suggestedText).toBe("celeste");
    expect(getResultsPanelState().inquiry?.initialCard.suggestedText).toBe("turquesa");
    expect(getTaskpaneShellState().status.message).toBe(
      "El texto cambió en el documento. No se modificó nada."
    );

    await acceptResultsPanelSuggestion("a");
    expect(accepted).toEqual(["celeste"]);
    expect(cardOf("a").state).toBe("accepted");
  });

  it("never adopts an unknown conflict text and preserves ordinary failures", async () => {
    const deps = makeDeps({
      acceptSuggestion: vi
        .fn()
        .mockRejectedValueOnce(
          Object.assign(new Error("conflict"), { status: "conflict", text: "desconocido" })
        )
        .mockRejectedValueOnce(new Error("Word falló")),
    });
    restoreResultsPanel(
      [entry("a", { suggestedText: "turquesa" }, { initialText: "celeste", origin: "author" })],
      deps
    );
    await acceptResultsPanelSuggestion("a");
    expect(cardOf("a")).toMatchObject({
      state: "pending",
      updateProblem: "conflict",
      initialText: "celeste",
      suggestion: { suggestedText: "turquesa" },
    });

    await acceptResultsPanelSuggestion("a");
    expect(cardOf("a")).toMatchObject({
      state: "error",
      resolutionNote: "(no se pudo resolver; reintentá)",
    });
    expect(getTaskpaneShellState().status.message).toBe("Word falló");
  });
});
