import { describe, expect, it, vi } from "vitest";
import type { LedgerEntry, Suggestion } from "@stylistic/ui";
import type { ISuggestionUpdatePort } from "../../../ports";
import { SuggestionUpdateWorkflow } from "../SuggestionUpdateWorkflow";
import type { SuggestionUpdateLedger } from "../SuggestionUpdateWorkflow.types";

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

/** In-memory ledger that records writes and can reject them. */
class FakeLedger implements SuggestionUpdateLedger {
  current = entry();
  saved: string[] = [];
  failSave = false;
  entry = vi.fn(async (): Promise<LedgerEntry | undefined> => this.current);

  async saveProposal(id: string, from: string, to: string, origin: "alternative" | "author") {
    if (this.current.suggestion.id === id) {
      const next: LedgerEntry = {
        ...this.current,
        suggestion: { ...this.current.suggestion, suggestedText: to },
        initialText: this.current.initialText ?? from,
        origin,
      };
      if (next.initialText === to) {
        delete next.initialText;
        delete next.origin;
      }
      this.current = next;
    }
    this.saved.push(`save:${id}:${from}:${to}:${origin}`);
    if (this.failSave) {
      throw new Error("ledger unavailable");
    }
  }
}

/** Builds an update port that records writes and can fail. */
function makePort(options: { fail?: boolean } = {}) {
  const calls: string[] = [];
  const port: ISuggestionUpdatePort = {
    updatePendingSuggestion: vi.fn(async (target: Suggestion, text: string) => {
      calls.push(`update:${target.id}:${text}`);
      if (options.fail) {
        throw new Error("host write failed");
      }
    }),
  };
  return { port, calls };
}

describe("SuggestionUpdateWorkflow", () => {
  it("saves the proposal and keeps alternative origin when edited again, and restores the initial one", async () => {
    const ledger = new FakeLedger();
    ledger.current = entry({ origin: "alternative" });
    const { port, calls } = makePort();
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    await expect(workflow.updateSuggestion(ledger.current.suggestion, "nuevo")).resolves.toEqual({
      status: "updated",
    });
    expect(ledger.current).toMatchObject({
      suggestion: { suggestedText: "nuevo" },
      initialText: "gato",
      origin: "alternative",
    });
    expect(ledger.current).not.toHaveProperty("update");
    expect(calls).toEqual(["update:s1:nuevo"]);
    expect(ledger.saved).toEqual(["save:s1:gato:nuevo:alternative"]);

    await expect(
      workflow.updateSuggestion(ledger.current.suggestion, "gato", "author")
    ).resolves.toEqual({ status: "updated" });
    expect(ledger.current.suggestion.suggestedText).toBe("gato");
    expect(ledger.current).not.toHaveProperty("initialText");
    expect(ledger.current).not.toHaveProperty("origin");
    expect(calls).toEqual(["update:s1:nuevo", "update:s1:gato"]);
  });

  it("does nothing for the same text, comments, missing entries and blank proposals", async () => {
    const ledger = new FakeLedger();
    const { port, calls } = makePort();
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    await expect(workflow.updateSuggestion(entry().suggestion, "gato")).resolves.toEqual({
      status: "updated",
    });
    const comment = entry().suggestion;
    comment.type = "comment-only";
    comment.suggestedText = undefined;
    await expect(workflow.updateSuggestion(comment, "otro")).resolves.toEqual({ status: "failed" });
    ledger.entry.mockResolvedValueOnce(undefined);
    await expect(workflow.updateSuggestion(entry().suggestion, "otro")).resolves.toEqual({
      status: "failed",
    });
    expect(calls).toEqual([]);
    expect(ledger.saved).toEqual([]);
  });

  it("writes the mark once and records the proposal only after the host succeeds", async () => {
    const ledger = new FakeLedger();
    const { port, calls } = makePort();
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    await expect(workflow.updateSuggestion(entry().suggestion, "nuevo")).resolves.toEqual({
      status: "updated",
    });
    expect(calls).toEqual(["update:s1:nuevo"]);
    expect(ledger.saved).toEqual(["save:s1:gato:nuevo:author"]);
  });

  it("keeps the ledger as it was when the host write fails", async () => {
    const ledger = new FakeLedger();
    const before = ledger.current;
    const { port, calls } = makePort({ fail: true });
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    await expect(workflow.updateSuggestion(entry().suggestion, "nuevo")).resolves.toEqual({
      status: "failed",
    });
    expect(calls).toEqual(["update:s1:nuevo"]);
    expect(ledger.saved).toEqual([]);
    expect(ledger.current).toEqual(before);
  });

  it("reports the completed Word edit when metadata persistence fails after it", async () => {
    const ledger = new FakeLedger();
    ledger.failSave = true;
    const { port, calls } = makePort();
    const workflow = new SuggestionUpdateWorkflow(port, ledger);

    await expect(workflow.updateSuggestion(entry().suggestion, "nuevo")).resolves.toEqual({
      status: "updated",
    });
    expect(calls).toEqual(["update:s1:nuevo"]);
    expect(ledger.current.suggestion.suggestedText).toBe("nuevo");
  });
});
