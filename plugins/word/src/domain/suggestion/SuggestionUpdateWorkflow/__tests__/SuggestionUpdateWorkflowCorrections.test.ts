import { describe, expect, it, vi } from "vitest";
import type { LedgerEntry, Suggestion } from "@stylistic/ui";
import type {
  ISuggestionUpdatePort,
  SuggestionMarkReading,
  SuggestionUpdateRecoveryAction,
} from "../../../ports";
import { CONFLICT_UPDATE_MESSAGE } from "../SuggestionUpdateWorkflow.constants";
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

/** In-memory ledger fake with switchable checkpoint/final save failures. */
class FakeLedger implements SuggestionUpdateLedger {
  current = entry();
  calls: string[] = [];
  failStart = false;
  failFinish = false;
  entry = vi.fn(async () => this.current);

  async startUpdate(id: string, from: string, to: string, origin: "alternative" | "author") {
    this.calls.push(`start:${id}:${from}:${to}:${origin}`);
    if (this.failStart) throw new Error("checkpoint save failed");
    if (this.current.suggestion.id === id) {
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
    if (this.failFinish) throw new Error("final save failed");
    if (this.current.suggestion.id === id && this.current.update) {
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
  }

  async setProposal(id: string, text: string) {
    this.calls.push(`proposal:${id}:${text}`);
    if (this.current.suggestion.id === id) {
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

  recoverUpdate = vi.fn(async (_id: string): Promise<SuggestionUpdateRecoveryAction> => "none");
}

/** Builds an update port returning one mark reading and recording mark writes. */
function makePort(reading: SuggestionMarkReading): {
  port: ISuggestionUpdatePort;
  calls: string[];
} {
  const calls: string[] = [];
  const port: ISuggestionUpdatePort = {
    readSuggestionMark: vi.fn(async () => {
      calls.push("read");
      return reading;
    }),
    updatePendingSuggestion: vi.fn(async (target: Suggestion, text: string, original: string) => {
      calls.push(`update:${target.id}:${text}:${original}`);
    }),
    putBackPendingSuggestion: vi.fn(async () => true),
    cleanupSuggestionUpdateOperation: vi.fn(async () => undefined),
  };
  return { port, calls };
}

describe("SuggestionUpdateWorkflow persistence failures", () => {
  it("stops before the mark write when checkpoint persistence fails", async () => {
    const ledger = new FakeLedger();
    ledger.failStart = true;
    const before = ledger.current;
    const { port, calls } = makePort({
      present: true,
      proposal: "gato",
      originalText: "perro",
      original: "intact",
    });

    const outcome = await new SuggestionUpdateWorkflow(port, ledger).updateSuggestion(
      entry().suggestion,
      "nuevo"
    );

    expect(outcome).toEqual({ status: "failed" });
    expect(calls).toEqual(["read"]);
    expect(port.updatePendingSuggestion).not.toHaveBeenCalled();
    expect(ledger.calls).toEqual(["start:s1:gato:nuevo:author"]);
    expect(ledger.current).toEqual(before);
  });

  it("keeps the checkpoint and does not announce success when final persistence fails", async () => {
    const ledger = new FakeLedger();
    ledger.failFinish = true;
    const { port, calls } = makePort({
      present: true,
      proposal: "gato",
      originalText: "perro",
      original: "intact",
    });

    const outcome = await new SuggestionUpdateWorkflow(port, ledger).updateSuggestion(
      entry().suggestion,
      "nuevo"
    );

    expect(outcome).toEqual({ status: "failed" });
    expect(calls).toEqual(["read", "update:s1:nuevo:perro"]);
    expect(ledger.calls).toEqual(["start:s1:gato:nuevo:author", "finish:s1"]);
    expect(ledger.recoverUpdate).not.toHaveBeenCalled();
    expect(ledger.current.update).toEqual({ from: "gato", to: "nuevo" });
    expect(ledger.current.suggestion.suggestedText).toBe("gato");
  });
});

describe("SuggestionUpdateWorkflow resolution refusal", () => {
  it("refuses unknown proposals and missing marks without adopting text", async () => {
    for (const reading of [
      {
        present: true,
        proposal: "esmeralda",
        originalText: "perro",
        original: "intact" as const,
      },
      { present: true, originalText: "perro", original: "intact" as const },
      { present: false, original: "unknown" as const },
    ]) {
      const ledger = new FakeLedger();
      ledger.current = entry({
        suggestion: { ...entry().suggestion, suggestedText: "turquesa" },
        initialText: "celeste",
      });
      const { port } = makePort(reading);
      const workflow = new SuggestionUpdateWorkflow(port, ledger);

      const failure = await workflow
        .assertResolutionMatches(ledger.current.suggestion)
        .catch((error: unknown) => error);

      expect(failure).toMatchObject({ message: CONFLICT_UPDATE_MESSAGE, status: "conflict" });
      expect(failure).not.toHaveProperty("text");
      expect(ledger.calls).toEqual([]);
    }
  });

  it("refuses checkpoint mismatches and adopts only the known checkpoint proposal", async () => {
    const ledger = new FakeLedger();
    ledger.current = entry({
      suggestion: { ...entry().suggestion, suggestedText: "celeste" },
      initialText: "celeste",
      update: { from: "celeste", to: "turquesa" },
    });
    const known = makePort({
      present: true,
      proposal: "turquesa",
      originalText: "perro",
      original: "intact",
    });

    await expect(
      new SuggestionUpdateWorkflow(known.port, ledger).assertResolutionMatches(
        ledger.current.suggestion
      )
    ).rejects.toMatchObject({
      message: CONFLICT_UPDATE_MESSAGE,
      status: "conflict",
      text: "turquesa",
    });
    expect(ledger.calls).toEqual(["proposal:s1:turquesa"]);

    const mismatchLedger = new FakeLedger();
    mismatchLedger.current = entry({
      suggestion: { ...entry().suggestion, suggestedText: "celeste" },
      initialText: "celeste",
      update: { from: "celeste", to: "turquesa" },
    });
    const mismatch = makePort({
      present: true,
      proposal: "esmeralda",
      originalText: "perro",
      original: "intact",
    });

    await expect(
      new SuggestionUpdateWorkflow(mismatch.port, mismatchLedger).assertResolutionMatches(
        mismatchLedger.current.suggestion
      )
    ).rejects.toMatchObject({ message: CONFLICT_UPDATE_MESSAGE, status: "conflict" });
    expect(mismatchLedger.calls).toEqual([]);
  });

  it("allows a checkpoint when the card and mark match its from/to output", async () => {
    const ledger = new FakeLedger();
    ledger.current = entry({
      suggestion: { ...entry().suggestion, suggestedText: "turquesa" },
      initialText: "celeste",
      update: { from: "celeste", to: "turquesa" },
    });
    const { port } = makePort({
      present: true,
      proposal: "turquesa",
      originalText: "perro",
      original: "intact",
    });

    await expect(
      new SuggestionUpdateWorkflow(port, ledger).assertResolutionMatches(ledger.current.suggestion)
    ).resolves.toBeUndefined();
    expect(ledger.calls).toEqual([]);
  });

  it("refuses a checkpoint whose from/to outputs do not include the card text", async () => {
    const ledger = new FakeLedger();
    ledger.current = entry({
      suggestion: { ...entry().suggestion, suggestedText: "otro" },
      initialText: "celeste",
      update: { from: "celeste", to: "turquesa" },
    });
    const { port } = makePort({
      present: true,
      proposal: "otro",
      originalText: "perro",
      original: "intact",
    });

    await expect(
      new SuggestionUpdateWorkflow(port, ledger).assertResolutionMatches(ledger.current.suggestion)
    ).rejects.toMatchObject({ message: CONFLICT_UPDATE_MESSAGE, status: "conflict" });
    expect(ledger.calls).toEqual([]);
  });

  it("guards a checkpoint even without initialText", async () => {
    const ledger = new FakeLedger();
    ledger.current = entry({
      suggestion: { ...entry().suggestion, suggestedText: "turquesa" },
      update: { from: "celeste", to: "turquesa" },
    });
    const { port, calls } = makePort({
      present: true,
      proposal: "otro",
      originalText: "perro",
      original: "intact",
    });

    await expect(
      new SuggestionUpdateWorkflow(port, ledger).assertResolutionMatches(ledger.current.suggestion)
    ).rejects.toMatchObject({ message: CONFLICT_UPDATE_MESSAGE, status: "conflict" });
    expect(calls).toEqual(["read"]);
    expect(ledger.calls).toEqual([]);
  });

  it("preserves mismatched-anchor and partial Markdown behavior without comparing raw anchor", async () => {
    for (const scenario of [
      {
        anchor: "The old phrase",
        originalText: "The  old phrase",
        proposed: "turquesa",
        readingProposal: "turquesa",
      },
      {
        anchor: "texto",
        originalText: "texto",
        proposed: "Un *poco* de texto",
        readingProposal: "Un *poco* de texto",
      },
      {
        anchor: "perro",
        originalText: "perro",
        proposed: "*perro*",
        readingProposal: "perro",
      },
    ]) {
      const ledger = new FakeLedger();
      ledger.current = entry({
        suggestion: {
          ...entry().suggestion,
          anchor: scenario.anchor,
          suggestedText: scenario.proposed,
        },
        initialText: "celeste",
      });
      const { port } = makePort({
        present: true,
        proposal: scenario.readingProposal,
        originalText: scenario.originalText,
        original: "intact",
      });

      await expect(
        new SuggestionUpdateWorkflow(port, ledger).assertResolutionMatches(
          ledger.current.suggestion
        )
      ).resolves.toBeUndefined();
      expect(ledger.calls).toEqual([]);
    }
  });
});

describe("SuggestionUpdateWorkflow changed original", () => {
  it("refuses an update before checkpoint when original changed in a present mark", async () => {
    for (const reading of [
      { present: true, proposal: "gato", originalText: "gris", original: "intact" as const },
      { present: true, proposal: "gato", originalText: "perro", original: "changed" as const },
      { present: true, proposal: "celeste", originalText: "gris", original: "intact" as const },
    ]) {
      const ledger = new FakeLedger();
      ledger.current = entry({
        suggestion: { ...entry().suggestion, suggestedText: "gato" },
        initialText: "celeste",
      });
      const { port, calls } = makePort(reading);

      const outcome = await new SuggestionUpdateWorkflow(port, ledger).updateSuggestion(
        ledger.current.suggestion,
        "nuevo"
      );

      expect(outcome).toEqual({ status: "conflict" });
      expect(calls).toEqual(["read"]);
      expect(ledger.calls).toEqual([]);
      expect(ledger.current.update).toBeUndefined();
    }
  });

  it("refuses resolution without adoption or mark resolution when original changed", async () => {
    for (const reading of [
      { present: true, proposal: "nuevo", originalText: "gris", original: "intact" as const },
      { present: true, proposal: "gato", originalText: "gris", original: "intact" as const },
      { present: true, proposal: "nuevo", originalText: "perro", original: "changed" as const },
    ]) {
      const ledger = new FakeLedger();
      ledger.current = entry({
        suggestion: { ...entry().suggestion, suggestedText: "nuevo" },
        initialText: "gato",
      });
      const { port, calls } = makePort(reading);

      const failure = await new SuggestionUpdateWorkflow(port, ledger)
        .assertResolutionMatches(ledger.current.suggestion)
        .catch((error: unknown) => error);

      expect(failure).toMatchObject({ message: CONFLICT_UPDATE_MESSAGE, status: "conflict" });
      expect(failure).not.toHaveProperty("text");
      expect(calls).toEqual(["read"]);
      expect(ledger.calls).toEqual([]);
    }
  });

  it("keeps untouched beta.3 decisions with zero new reads even on changed original", async () => {
    const ledger = new FakeLedger();
    const { port, calls } = makePort({
      present: true,
      proposal: "otro",
      originalText: "gris",
      original: "changed",
    });

    await expect(
      new SuggestionUpdateWorkflow(port, ledger).assertResolutionMatches(ledger.current.suggestion)
    ).resolves.toBeUndefined();
    expect(calls).toEqual([]);
    expect(ledger.calls).toEqual([]);
  });
});
