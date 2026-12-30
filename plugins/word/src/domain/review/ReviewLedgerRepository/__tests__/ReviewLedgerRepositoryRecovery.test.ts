import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReviewLedger } from "@stylistic/ui";
import type { ReviewLedgerSnapshot, Suggestion } from "@stylistic/ui";
import type {
  IPendingArtifactsPort,
  IReviewLedgerPort,
  ISuggestionUpdatePort,
  SuggestionMarkReading,
} from "../../../ports";
import { ReviewLedgerRepository } from "../ReviewLedgerRepository";

/** Builds one pending track-change suggestion fixture. */
function suggestion(overrides: Partial<Suggestion> = {}): Suggestion {
  return {
    id: "s1",
    context: "El perro corre.",
    anchor: "perro",
    suggestedText: "gato",
    justification: "Mas preciso",
    category: "Claridad",
    severity: "medium",
    type: "track-change",
    ...overrides,
  };
}

/** In-memory ledger port that records every save. */
class FakeLedgerPort implements IReviewLedgerPort {
  saved: ReviewLedgerSnapshot[] = [];
  constructor(
    public stored: { status: "loaded"; snapshot: ReviewLedgerSnapshot } | { status: "absent" } = {
      status: "absent",
    }
  ) {}
  load = vi.fn(async () => this.stored);
  async save(snapshot: ReviewLedgerSnapshot): Promise<void> {
    this.saved.push(snapshot);
    this.stored = { status: "loaded", snapshot };
  }
  async clear(): Promise<void> {
    this.stored = { status: "absent" };
  }
}

/** Builds a stored ledger with a pending update checkpoint on s1. */
function checkpointLedger(): ReviewLedgerSnapshot {
  return ReviewLedger.empty()
    .recordAnalysis({
      analysisId: "a1",
      isSelection: false,
      recordedAt: "2026-12-30T10:00:00.000Z",
      suggestions: [
        suggestion({ suggestedText: "gato" }),
        suggestion({ id: "s2", suggestedText: "otra" }),
      ],
      failures: [],
    })
    .startUpdate("s1", "gato", "nuevo", "alternative")
    .toSnapshot();
}

/** Port reporting configurable pending artifact ids and recording call order. */
function artifacts(ids: string[], order: string[]): IPendingArtifactsPort {
  return {
    getPendingSuggestionIds: vi.fn(async () => {
      order.push("artifacts");
      return new Set(ids);
    }),
  };
}

/** Fake update port driven by one mark reading and optional failures. */
function updatePort(
  reading: SuggestionMarkReading,
  options: { putBack?: boolean; order?: string[]; failCleanup?: boolean } = {}
): ISuggestionUpdatePort {
  const order = options.order ?? [];
  return {
    readSuggestionMark: vi.fn(async () => {
      order.push("readMark");
      return reading;
    }),
    updatePendingSuggestion: vi.fn(async () => undefined),
    putBackPendingSuggestion: vi.fn(async () => {
      order.push("putBack");
      return options.putBack ?? true;
    }),
    cleanupSuggestionUpdateOperation: vi.fn(async () => {
      if (options.failCleanup) throw new Error("cleanup failed");
    }),
  };
}

describe("ReviewLedgerRepository update recovery", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it.each([
    [
      "finish",
      { present: true, proposal: "nuevo", originalText: "perro", original: "intact" },
      "nuevo",
      true,
    ],
    [
      "undo",
      { present: true, proposal: "gato", originalText: "perro", original: "intact" },
      "gato",
      false,
    ],
    ["put-back", { present: false, originalText: "perro", original: "intact" }, "gato", false],
    ["conflict changed/unknown", { present: false, original: "unknown" }, "gato", false],
    [
      "conflict other proposal",
      { present: true, proposal: "otro", originalText: "perro", original: "intact" },
      "gato",
      false,
    ],
  ] as Array<[string, SuggestionMarkReading, string, boolean]>)(
    "recovers S3 row before reconcile: %s",
    async (_name, reading, expectedText, finish) => {
      const order: string[] = [];
      const port = new FakeLedgerPort({ status: "loaded", snapshot: checkpointLedger() });
      const update = updatePort(reading, { order });
      const repository = new ReviewLedgerRepository(port, artifacts(["s1"], order), update);

      const restored = await repository.restore();

      expect(order.indexOf("readMark")).toBeLessThan(order.indexOf("artifacts"));
      const entry = restored.status === "restored" ? restored.ledger.entries[0] : undefined;
      expect(entry?.suggestion.suggestedText).toBe(expectedText);
      expect(entry).not.toHaveProperty("update");
      if (finish) expect(entry?.initialText).toBe("gato");
      if (_name === "undo") {
        expect(entry).not.toHaveProperty("initialText");
        expect(entry).not.toHaveProperty("origin");
      }
      if (_name === "put-back") {
        expect(update.putBackPendingSuggestion).toHaveBeenCalledWith(
          expect.objectContaining({ id: "s1" }),
          "gato",
          "perro"
        );
        expect(entry?.review).toEqual({ kind: "pending" });
      }
      if (_name.startsWith("conflict")) {
        expect(update.putBackPendingSuggestion).not.toHaveBeenCalled();
        expect(console.warn).toHaveBeenCalledOnce();
      }
    }
  );

  it("reports a missing-mark conflict once and ignores cleanup failures", async () => {
    const port = new FakeLedgerPort({ status: "loaded", snapshot: checkpointLedger() });
    const update = updatePort({ present: false, original: "unknown" });
    const repository = new ReviewLedgerRepository(port, artifacts(["s1"], []), update);
    await repository.restore();
    const writes = port.saved.length;
    await repository.restore();
    expect(update.readSuggestionMark).toHaveBeenCalledOnce();
    expect(port.saved.length).toBeLessThanOrEqual(writes + 1);

    const cleanupPort = new FakeLedgerPort({ status: "loaded", snapshot: checkpointLedger() });
    const cleanupUpdate = updatePort(
      { present: true, proposal: "nuevo", originalText: "perro", original: "intact" },
      { failCleanup: true }
    );
    const restored = await new ReviewLedgerRepository(
      cleanupPort,
      artifacts(["s1"], []),
      cleanupUpdate
    ).restore();
    expect(
      restored.status === "restored" && restored.ledger.entries[0]?.suggestion.suggestedText
    ).toBe("nuevo");
  });

  it("falls back to conflict when put-back rejects or reading fails", async () => {
    for (const mode of ["reject", "throw"] as const) {
      const port = new FakeLedgerPort({ status: "loaded", snapshot: checkpointLedger() });
      const update = updatePort({ present: false, original: "intact" });
      if (mode === "reject")
        vi.mocked(update.putBackPendingSuggestion).mockRejectedValueOnce(new Error("busy"));
      else vi.mocked(update.readSuggestionMark).mockRejectedValueOnce(new Error("busy"));
      const restored = await new ReviewLedgerRepository(
        port,
        artifacts(["s1", "s2"], []),
        update
      ).restore();
      const entry = restored.status === "restored" ? restored.ledger.entries[0] : undefined;
      expect(entry?.suggestion.suggestedText).toBe("gato");
      expect(entry).not.toHaveProperty("update");
    }
  });
});

describe("ReviewLedgerRepository update writes", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  /** Builds a repository with one pending suggestion already stored. */
  async function readyRepository() {
    const port = new FakeLedgerPort();
    const repository = new ReviewLedgerRepository(port, artifacts(["s1"], []));
    await repository.recordAnalysis({
      analysisId: "a1",
      isSelection: false,
      recordedAt: "2026-12-30T10:00:00.000Z",
      suggestions: [suggestion()],
      failures: [],
    });
    port.saved.length = 0;
    return { port, repository };
  }

  it("starts, finishes, undoes, sets known proposals and ignores unknown ids", async () => {
    const { port, repository } = await readyRepository();
    await repository.startUpdate("s1", "gato", "nuevo", "author");
    expect((await repository.entry("s1"))?.update).toEqual({ from: "gato", to: "nuevo" });
    await repository.finishUpdate("s1");
    expect(await repository.entry("s1")).toMatchObject({
      suggestion: { suggestedText: "nuevo" },
      initialText: "gato",
      origin: "author",
    });
    await repository.startUpdate("s1", "nuevo", "gato", "author");
    await repository.finishUpdate("s1");
    const restored = await repository.entry("s1");
    expect(restored?.suggestion.suggestedText).toBe("gato");
    expect(restored).not.toHaveProperty("initialText");
    expect(restored).not.toHaveProperty("origin");

    await repository.startUpdate("s1", "gato", "nuevo", "alternative");
    await repository.finishUpdate("s1");
    await repository.setProposal("s1", "gato");
    expect(await repository.entry("s1")).toMatchObject({ suggestion: { suggestedText: "gato" } });
    expect(await repository.entry("s1")).not.toHaveProperty("initialText");

    const writes = port.saved.length;
    await repository.startUpdate("missing", "a", "b", "author");
    await repository.finishUpdate("missing");
    await repository.undoUpdate("missing");
    await repository.setProposal("missing", "b");
    await repository.setProposal("s1", "gato");
    expect(await repository.entry("missing")).toBeUndefined();
    expect(port.saved.length).toBe(writes);
  });

  it("recovers one update, returns none without port/checkpoint, and leaves no-checkpoint entries unread", async () => {
    const port = new FakeLedgerPort({ status: "loaded", snapshot: checkpointLedger() });
    const update = updatePort({
      present: true,
      proposal: "nuevo",
      originalText: "perro",
      original: "intact",
    });
    const repository = new ReviewLedgerRepository(port, artifacts(["s1", "s2"], []), update);
    await expect(repository.recoverUpdate("s1")).resolves.toBe("finish");
    expect((await repository.entry("s1"))?.suggestion.suggestedText).toBe("nuevo");
    expect(port.saved.length).toBe(1);

    const blocked = new ReviewLedgerRepository(
      new FakeLedgerPort({ status: "unsupported", schemaVersion: 9 } as never),
      artifacts([], []),
      updatePort({ present: false, original: "unknown" })
    );
    expect(await blocked.entry("s1")).toBeUndefined();
    expect(await blocked.recoverUpdate("s1")).toBe("none");

    const loaded = new FakeLedgerPort({ status: "loaded", snapshot: checkpointLedger() });
    expect(
      await new ReviewLedgerRepository(loaded, artifacts(["s1", "s2"], [])).recoverUpdate("s1")
    ).toBe("none");

    const { repository: ready } = await readyRepository();
    expect(await ready.recoverUpdate("s1")).toBe("none");

    const plain = new FakeLedgerPort({
      status: "loaded",
      snapshot: ReviewLedger.empty()
        .recordAnalysis({
          analysisId: "a1",
          isSelection: false,
          recordedAt: "2026-12-30T10:00:00.000Z",
          suggestions: [suggestion()],
          failures: [],
        })
        .toSnapshot(),
    });
    const plainUpdate = updatePort({
      present: true,
      proposal: "gato",
      originalText: "perro",
      original: "intact",
    });
    const noCheckpoint = new ReviewLedgerRepository(plain, artifacts(["s1"], []), plainUpdate);
    expect(await noCheckpoint.recoverUpdate("s1")).toBe("none");
    await noCheckpoint.restore();
    expect(plainUpdate.readSuggestionMark).not.toHaveBeenCalled();
  });
});
