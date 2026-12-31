import { afterEach, describe, expect, it, vi } from "vitest";
import { ResolveSuggestionCommand } from "../ResolveSuggestionCommand";
import {
  installWordWithContext,
  makeOperationalWrapperTag,
  makeOperationalWrapperTitle,
  makeResolveSuggestionContext,
  makeSuggestion,
} from "../../__tests__/WordAdapterActionTestHelper";
import {
  makeObservabilityPortSpy,
  makeWorkflowSuggestion,
} from "./ResolveSuggestionWorkflowTestHelper";

/** Fake request context exposing one pending Stylistic artifact for state inspection. */
function makeInspectableContext() {
  return {
    document: {
      contentControls: { items: [{ tag: "stylistic:track-change:s-1" }], load: vi.fn() },
      load: vi.fn(),
      changeTrackingMode: "trackAll",
    },
    sync: vi.fn(async () => undefined),
  };
}

/**
 * Installs a `Word` global whose `run` rejects the first `rejectedRuns` calls and runs the
 * callback against the context afterwards.
 */
function installWordRun(context: unknown, rejectedRuns: number, failure: unknown) {
  let calls = 0;
  const run = vi.fn(async (callback: (ctx: unknown) => Promise<unknown>) => {
    calls += 1;
    if (calls <= rejectedRuns) {
      throw failure;
    }
    return callback(context);
  });
  (globalThis as unknown as { Word: unknown }).Word = {
    run,
    ChangeTrackingMode: { off: "off", trackAll: "trackAll", trackMine: "trackMine" },
  };
  return run;
}

describe("ResolveSuggestionCommand.execute", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete (globalThis as unknown as { Word?: unknown }).Word;
  });

  it("returns a stable error result built from a fresh document state when the host throws", async () => {
    const run = installWordRun(makeInspectableContext(), 1, {
      message: "host exploded",
      code: "GeneralException",
    });
    const command = new ResolveSuggestionCommand(
      makeWorkflowSuggestion({ id: "s-1" }),
      "accept",
      makeObservabilityPortSpy()
    );

    const result = await command.execute();

    expect(run).toHaveBeenCalledTimes(2);
    expect(result.status).toBe("error");
    expect(result.error).toBe("host exploded");
    expect(result.trackedChangesAffected).toBe(0);
    expect(result.pendingAfter).toEqual({
      pendingStylisticArtifacts: 1,
      hasPendingStylisticArtifacts: true,
      trackChangesActive: true,
    });
  });

  it("falls back to an empty document state when the state read fails too", async () => {
    installWordRun(makeInspectableContext(), 2, new Error("Word is gone"));
    const command = new ResolveSuggestionCommand(makeWorkflowSuggestion(), "reject");

    const result = await command.execute();

    expect(result.status).toBe("error");
    expect(result.error).toBe("Word is gone");
    expect(result.pendingAfter).toEqual({
      pendingStylisticArtifacts: 0,
      hasPendingStylisticArtifacts: false,
      trackChangesActive: false,
    });
  });

  it("resolves the selected mark after a proposal edit is undone to another subtype in Word", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const card = makeSuggestion({
      id: "s-undo",
      context: "Contexto con texto original.",
      anchor: "texto original",
      suggestedText: "texto nuevo",
    });
    const formattingTitle = makeOperationalWrapperTitle({
      suggestionId: card.id,
      trackChangeSubtype: "formatting",
      formatTag: `stylistic:track-change:${card.id}`,
      anchorValue: card.context,
    });
    for (const action of ["accept", "reject"] as const) {
      const handler = vi.fn();
      const context = makeResolveSuggestionContext({
        ccFound: true,
        ccTag: makeOperationalWrapperTag(card.id),
        ccTitle: formattingTitle,
        rangeTCItems: [{ id: "tc-format", type: "Formatted", accept: handler, reject: handler }],
        comments: [],
      });
      installWordWithContext(context);

      const result = await new ResolveSuggestionCommand(card, action).execute();

      expect(result.status).toBe(action === "accept" ? "accepted" : "rejected");
      expect(handler).toHaveBeenCalledOnce();
    }
  });
});
