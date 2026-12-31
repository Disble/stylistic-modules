import { describe, expect, it, vi } from "vitest";
import type { LedgerEntry, Suggestion, SuggestionResolutionMediatorResult } from "@stylistic/ui";
import type {
  ISuggestionUpdatePort,
  SuggestionMarkReading,
  SuggestionUpdateRecoveryAction,
} from "../../../ports";
import type { UpdateOutcome } from "@stylistic/core";
import { SuggestionUpdateWorkflow } from "../SuggestionUpdateWorkflow";
import { CONFLICT_UPDATE_MESSAGE } from "../SuggestionUpdateWorkflow.constants";
import type { SuggestionUpdateLedger } from "../SuggestionUpdateWorkflow.types";
import { SuggestionProposalGuard } from "../../SuggestionProposalGuard";

/** Builds one pending ledger entry fixture. */
function entry(overrides: Partial<LedgerEntry> = {}): LedgerEntry {
  return {
    analysisId: "a1",
    recordedAt: "2026-12-30T10:00:00.000Z",
    isSelection: false,
    suggestion: {
      id: "s1",
      context: "El perro corre.",
      anchor: "perro",
      suggestedText: "gato",
      justification: "Mas preciso",
      category: "Claridad",
      severity: "medium",
      type: "track-change",
    },
    review: { kind: "pending" },
    ...overrides,
  };
}

/** Fake ledger recording the order of every write. */
class FakeUpdateLedger implements SuggestionUpdateLedger {
  current: LedgerEntry | undefined = entry();
  calls: string[] = [];
  recoverAction: SuggestionUpdateRecoveryAction = "none";

  entry = vi.fn(async () => this.current);

  async startUpdate(id: string, from: string, to: string, origin: "alternative" | "author") {
    this.calls.push(`start:${id}:${from}:${to}:${origin}`);
    if (this.current?.suggestion.id === id) {
      this.current = {
        ...this.current,
        update: { from, to },
        initialText: this.current.initialText ?? from,
        origin,
      };
    }
  }

  async finishUpdate(id: string) {
    this.calls.push(`finish:${id}`);
    if (this.current?.suggestion.id === id && this.current.update) {
      const { to } = this.current.update;
      const next: LedgerEntry = {
        ...this.current,
        suggestion: { ...this.current.suggestion, suggestedText: to },
      };
      delete next.update;
      if (next.initialText !== undefined && to === next.initialText) {
        delete next.initialText;
        delete next.origin;
      }
      this.current = next;
    }
  }

  async undoUpdate(id: string) {
    this.calls.push(`undo:${id}`);
    if (this.current?.suggestion.id === id && this.current.update) {
      const { from } = this.current.update;
      const next: LedgerEntry = {
        ...this.current,
        suggestion: { ...this.current.suggestion, suggestedText: from },
      };
      delete next.update;
      if (next.initialText !== undefined && from === next.initialText) {
        delete next.initialText;
        delete next.origin;
      }
      this.current = next;
    }
  }

  async setProposal(id: string, text: string) {
    this.calls.push(`proposal:${id}:${text}`);
    if (this.current?.suggestion.id === id) {
      const next: LedgerEntry = {
        ...this.current,
        suggestion: { ...this.current.suggestion, suggestedText: text },
      };
      if (next.initialText !== undefined && text === next.initialText) {
        delete next.initialText;
        delete next.origin;
      }
      this.current = next;
    }
  }

  recoverUpdate = vi.fn(async (id: string): Promise<SuggestionUpdateRecoveryAction> => {
    this.calls.push(`recover:${id}`);
    return this.recoverAction;
  });
}

/** Fake update port scripted with one mark reading and optional failures. */
function makePort(reading: SuggestionMarkReading, options: { failUpdate?: boolean } = {}) {
  const calls: string[] = [];
  const port: ISuggestionUpdatePort = {
    readSuggestionMark: vi.fn(async () => {
      calls.push("read");
      return reading;
    }),
    updatePendingSuggestion: vi.fn(
      async (target: Suggestion, text: string, originalText: string) => {
        calls.push(`update:${target.id}:${text}:${originalText}`);
        if (options.failUpdate) throw new Error("Word failed");
      }
    ),
    putBackPendingSuggestion: vi.fn(async () => true),
    cleanupSuggestionUpdateOperation: vi.fn(async () => undefined),
  };
  return { port, calls };
}

describe("SuggestionUpdateWorkflow.updateSuggestion", () => {
  it("writes the checkpoint before changing the mark, then finishes with the new proposal", async () => {
    const ledger = new FakeUpdateLedger();
    const { port, calls } = makePort({
      present: true,
      proposal: "gato",
      originalText: "perro",
      original: "intact",
    });
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    const outcome = await workflow.updateSuggestion(entry().suggestion, "nuevo");

    expect(outcome).toEqual({ status: "updated" });
    expect(ledger.calls).toEqual(["start:s1:gato:nuevo:author", "finish:s1"]);
    expect(calls).toEqual(["read", "update:s1:nuevo:perro"]);
    expect(ledger.current).toMatchObject({
      suggestion: { suggestedText: "nuevo" },
      initialText: "gato",
      origin: "author",
    });
    expect(ledger.current).not.toHaveProperty("update");
  });

  it("keeps the alternative origin and compares formatting by what applying produces", async () => {
    const ledger = new FakeUpdateLedger();
    ledger.current = entry({
      origin: "alternative",
      suggestion: { ...entry().suggestion, suggestedText: "*perro*" },
    });
    const reading: SuggestionMarkReading = {
      present: true,
      proposal: "perro",
      originalText: "perro",
      original: "intact",
    };
    const { port, calls } = makePort(reading);
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    await expect(workflow.updateSuggestion(ledger.current.suggestion, "nuevo")).resolves.toEqual({
      status: "updated",
    });
    reading.proposal = "nuevo";
    const next = await workflow.updateSuggestion(
      { ...ledger.current!.suggestion },
      "otro",
      "author"
    );

    expect(next).toEqual({ status: "updated" });
    expect(ledger.current?.origin).toBe("alternative");
    expect(ledger.current?.initialText).toBe("*perro*");
    expect(calls).toContain("update:s1:nuevo:perro");
  });

  it("updates a proposal with Markdown inside a longer text", async () => {
    const ledger = new FakeUpdateLedger();
    const phrase = "Un *poco* de texto";
    const suggestion = { ...entry().suggestion, anchor: "texto", suggestedText: phrase };
    ledger.current = entry({ suggestion });
    const reading: SuggestionMarkReading = {
      present: true,
      proposal: phrase,
      originalText: "texto",
      original: "intact",
    };
    const { port, calls } = makePort(reading);
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    const outcome = await workflow.updateSuggestion(suggestion, "Otro *poco* distinto");

    expect(outcome).toEqual({ status: "updated" });
    expect(calls).toEqual(["read", "update:s1:Otro *poco* distinto:texto"]);
  });

  it("uses the anchor when the mark reading has no original text", async () => {
    const ledger = new FakeUpdateLedger();
    const { port, calls } = makePort({ present: true, proposal: "gato", original: "intact" });
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    await expect(workflow.updateSuggestion(entry().suggestion, "nuevo")).resolves.toEqual({
      status: "updated",
    });
    expect(calls).toEqual(["read", "update:s1:nuevo:perro"]);
  });

  it("conflicts without a text when the mark reading has no proposal", async () => {
    const ledger = new FakeUpdateLedger();
    const { port } = makePort({ present: true, original: "intact" });
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    await expect(workflow.updateSuggestion(entry().suggestion, "nuevo")).resolves.toEqual({
      status: "conflict",
    });
  });

  it("fails without reading when the ledger has no entry", async () => {
    const ledger = new FakeUpdateLedger();
    ledger.entry.mockResolvedValueOnce(undefined);
    const { port, calls } = makePort({
      present: true,
      proposal: "gato",
      originalText: "perro",
      original: "intact",
    });
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    await expect(workflow.updateSuggestion(entry().suggestion, "nuevo")).resolves.toEqual({
      status: "failed",
    });
    expect(calls).toEqual([]);
  });

  it("closes without writing when the proposal is already that text or is a comment", async () => {
    const ledger = new FakeUpdateLedger();
    const { port, calls } = makePort({
      present: true,
      proposal: "gato",
      originalText: "perro",
      original: "intact",
    });
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    await expect(workflow.updateSuggestion(entry().suggestion, "gato")).resolves.toEqual({
      status: "updated",
    });
    const comment = entry().suggestion;
    comment.type = "comment-only";
    comment.suggestedText = undefined;
    await expect(workflow.updateSuggestion(comment, "otro")).resolves.toEqual({ status: "failed" });
    expect(calls).toEqual([]);
  });

  it("conflicts with zero writes and takes a known document proposal", async () => {
    const ledger = new FakeUpdateLedger();
    ledger.current = entry({ initialText: "celeste", origin: "alternative" });
    const { port, calls } = makePort({
      present: true,
      proposal: "celeste",
      original: "intact",
    });
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    const outcome = await workflow.updateSuggestion(ledger.current!.suggestion, "nuevo", "author");

    expect(outcome).toEqual({ status: "conflict", text: "celeste" });
    expect(calls).toEqual(["read"]);
    expect(ledger.calls).toEqual(["proposal:s1:celeste"]);
  });

  it("conflicts without a text when the document proposal is unknown", async () => {
    const ledger = new FakeUpdateLedger();
    const { port, calls } = makePort({
      present: true,
      proposal: "raro",
      originalText: "perro",
      original: "intact",
    });
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    await expect(workflow.updateSuggestion(entry().suggestion, "nuevo", "author")).resolves.toEqual(
      { status: "conflict" }
    );
    expect(calls).toEqual(["read"]);
    expect(ledger.calls).toEqual([]);
  });

  it("covers Ctrl+Z after an update: the previous proposal is a conflict", async () => {
    const ledger = new FakeUpdateLedger();
    ledger.current = entry({
      suggestion: { ...entry().suggestion, suggestedText: "nuevo" },
      initialText: "gato",
      origin: "author",
    });
    const { port } = makePort({
      present: true,
      proposal: "gato",
      originalText: "perro",
      original: "intact",
    });
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    const outcome = await workflow.updateSuggestion(ledger.current!.suggestion, "otro", "author");

    expect(outcome).toEqual({ status: "conflict", text: "gato" });
    expect(ledger.current?.suggestion.suggestedText).toBe("gato");
    expect(ledger.current).not.toHaveProperty("initialText");
  });

  it("recovers a failed write: finish reports updated and other actions report failed", async () => {
    for (const [action, expected] of [
      ["finish", "updated"],
      ["undo", "failed"],
      ["put-back", "failed"],
      ["conflict", "failed"],
      ["reject", "failed"],
    ] as const) {
      const ledger = new FakeUpdateLedger();
      if (action === "reject") {
        ledger.recoverUpdate.mockImplementationOnce(async (id: string) => {
          ledger.calls.push(`recover:${id}`);
          throw new Error("ledger down");
        });
      } else {
        ledger.recoverAction = action;
      }
      const { port } = makePort(
        { present: true, proposal: "gato", originalText: "perro", original: "intact" },
        { failUpdate: true }
      );
      const workflow = new SuggestionUpdateWorkflow(port, ledger);

      const outcome: UpdateOutcome = await workflow.updateSuggestion(
        entry().suggestion,
        "nuevo",
        "author"
      );

      expect(outcome).toEqual({ status: expected });
      expect(ledger.calls).toContain("recover:s1");
    }
  });
});

describe("SuggestionUpdateWorkflow.assertResolutionMatches", () => {
  it("does not read the mark without initialText or update", async () => {
    const ledger = new FakeUpdateLedger();
    const { port, calls } = makePort({ present: false, original: "unknown" });
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    await expect(workflow.assertResolutionMatches(entry().suggestion)).resolves.toBeUndefined();
    expect(calls).toEqual([]);
  });

  it("throws the conflict with known text and takes the initial proposal when the mark went back to it", async () => {
    const ledger = new FakeUpdateLedger();
    ledger.current = entry({
      suggestion: { ...entry().suggestion, suggestedText: "nuevo" },
      initialText: "gato",
    });
    const { port } = makePort({
      present: true,
      proposal: "gato",
      originalText: "perro",
      original: "intact",
    });
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    await expect(
      workflow.assertResolutionMatches(ledger.current!.suggestion)
    ).rejects.toMatchObject({ message: CONFLICT_UPDATE_MESSAGE, status: "conflict", text: "gato" });
    expect(ledger.calls).toEqual(["proposal:s1:gato"]);
    expect(ledger.current?.suggestion.suggestedText).toBe("gato");
  });

  it("lets accept and reject proceed with initialText when the mark proposes the updated output", async () => {
    const ledger = new FakeUpdateLedger();
    ledger.current = entry({
      suggestion: { ...entry().suggestion, anchor: "perro", suggestedText: "*perro*" },
      initialText: "gato",
      origin: "author",
    });
    const { port } = makePort({
      present: true,
      proposal: "perro",
      originalText: "perro",
      original: "intact",
    });
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    await expect(
      workflow.assertResolutionMatches(ledger.current!.suggestion)
    ).resolves.toBeUndefined();
    expect(ledger.calls).toEqual([]);
  });
});

describe("SuggestionProposalGuard", () => {
  /** Builds a mediator result fixture. */
  function result(): SuggestionResolutionMediatorResult {
    return {
      status: "accepted",
      trackedChangesAffected: 1,
      commentDeleted: true,
      pendingAfter: {
        pendingStylisticArtifacts: 0,
        hasPendingStylisticArtifacts: false,
        trackChangesActive: true,
      },
      documentState: "pending-review",
      taskpaneState: {
        documentState: "pending-review",
        showDisableTrackChangesCta: false,
        showCleanupSection: false,
      },
      feedbackStatus: "sent",
    };
  }

  it("delegates accept and reject without reading an unedited card", async () => {
    const ledger = new FakeUpdateLedger();
    const { port, calls } = makePort({ present: true, proposal: "otro", original: "intact" });
    const workflow = new SuggestionUpdateWorkflow(port, ledger);
    const inner = {
      acceptSuggestion: vi.fn(async () => result()),
      rejectSuggestion: vi.fn(async () => ({ ...result(), status: "rejected" as const })),
    };
    const guard = new SuggestionProposalGuard(inner, workflow);

    await expect(guard.acceptSuggestion(entry().suggestion)).resolves.toEqual(result());
    await expect(guard.rejectSuggestion(entry().suggestion)).resolves.toMatchObject({
      status: "rejected",
    });
    expect(calls).toEqual([]);
    expect(inner.acceptSuggestion).toHaveBeenCalledOnce();
    expect(inner.rejectSuggestion).toHaveBeenCalledOnce();
  });

  it("stops accept and reject after an undo to deletion even when initialText is empty", async () => {
    const ledger = new FakeUpdateLedger();
    const { port } = makePort({
      present: true,
      proposal: "",
      originalText: "perro",
      original: "intact",
    });
    const workflow = new SuggestionUpdateWorkflow(port, ledger);
    const inner = {
      acceptSuggestion: vi.fn(async () => result()),
      rejectSuggestion: vi.fn(async () => ({ ...result(), status: "rejected" as const })),
    };
    const guard = new SuggestionProposalGuard(inner, workflow);

    for (const resolve of [
      guard.acceptSuggestion.bind(guard),
      guard.rejectSuggestion.bind(guard),
    ]) {
      ledger.current = entry({
        suggestion: { ...entry().suggestion, suggestedText: "gato" },
        initialText: "",
      });
      await expect(resolve(ledger.current.suggestion)).rejects.toThrow(CONFLICT_UPDATE_MESSAGE);
      expect(ledger.current.suggestion.suggestedText).toBe("");
    }
    expect(inner.acceptSuggestion).not.toHaveBeenCalled();
    expect(inner.rejectSuggestion).not.toHaveBeenCalled();
  });

  it("stops accept and reject before calling the inner resolver on a conflict", async () => {
    const ledger = new FakeUpdateLedger();
    ledger.current = entry({
      suggestion: { ...entry().suggestion, suggestedText: "nuevo" },
      initialText: "gato",
    });
    const { port } = makePort({
      present: true,
      proposal: "gato",
      originalText: "perro",
      original: "intact",
    });
    const workflow = new SuggestionUpdateWorkflow(port, ledger);
    const inner = {
      acceptSuggestion: vi.fn(async () => result()),
      rejectSuggestion: vi.fn(async () => ({ ...result(), status: "rejected" as const })),
    };
    const guard = new SuggestionProposalGuard(inner, workflow);

    for (const calls of [guard.acceptSuggestion.bind(guard), guard.rejectSuggestion.bind(guard)]) {
      ledger.current = entry({
        suggestion: { ...entry().suggestion, suggestedText: "nuevo" },
        initialText: "gato",
      });
      await expect(calls(ledger.current.suggestion)).rejects.toMatchObject({
        message: CONFLICT_UPDATE_MESSAGE,
        status: "conflict",
        text: "gato",
      });
    }
    expect(inner.acceptSuggestion).not.toHaveBeenCalled();
    expect(inner.rejectSuggestion).not.toHaveBeenCalled();
  });
});
