import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Suggestion } from "@stylistic/ui";
import { UpdateSuggestionCommand } from "../UpdateSuggestionCommand";
import {
  installRuns,
  makeContext,
  makeControl,
  makeRange,
  queueWrapper,
  setLocateMock,
  suggestion,
} from "./UpdateSuggestionCommandTestHelper";

/** Collaborator mocks shared by the module mocks below. */
const mocks = vi.hoisted(() => ({
  locate: vi.fn(),
  findComment: vi.fn(),
  observe: vi.fn(),
  execute: vi.fn(),
  applyAt: vi.fn(),
  insertAll: vi.fn(),
}));

vi.mock("../../resolve-suggestion/SuggestionLocator", () => ({
  SuggestionLocator: class {
    locateResolutionArtifacts(target: Suggestion) {
      return mocks.locate(target);
    }

    findColocatedStylisticComment(target: Suggestion, wrapper: unknown) {
      return mocks.findComment(target, wrapper);
    }
  },
}));

vi.mock("../../resolve-suggestion/SuggestionResolutionObserver", () => ({
  SuggestionResolutionObserver: class {
    observeResolutionCandidates(...args: unknown[]) {
      return mocks.observe(...args);
    }
  },
}));

vi.mock("../../resolve-suggestion/ResolveSuggestionOperationalExecutor", () => ({
  ResolveSuggestionOperationalExecutor: class {
    execute(...args: unknown[]) {
      return mocks.execute(...args);
    }
  },
}));

vi.mock("../../ApplySuggestionCommand", () => ({
  ApplySuggestionCommand: class {
    applyAt(...args: unknown[]) {
      return mocks.applyAt(...args);
    }
  },
}));

vi.mock("../../apply-comments/PendingCommentExecutor", () => ({
  PendingCommentExecutor: class {
    insertAll(comments: unknown[]) {
      return mocks.insertAll(comments);
    }
  },
}));

setLocateMock(mocks.locate);

describe("UpdateSuggestionCommand.update", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.execute.mockResolvedValue({ attempted: 2, completed: 2, remaining: 0 });
    mocks.observe.mockResolvedValue({
      observationStatus: "confirmed-pending",
      selectedComment: { comment: {} },
    });
    mocks.findComment.mockResolvedValue(null);
  });

  afterEach(() => {
    delete (globalThis as unknown as { Word?: unknown }).Word;
  });

  /** Builds the contexts and mocks of one successful update run. */
  function successSetup(trackingMode: "off" | "trackAll") {
    const tag = "stylistic-update-operation:s1";
    const controls: unknown[] = [];
    const opControl = makeControl(
      tag,
      makeRange({ current: "perro", original: "", searchHits: [{}] })
    );
    const first = makeContext({
      wrapper: { current: "gato", original: "perro" },
      controls,
      trackingMode,
      onInsert: () => {
        controls.push(opControl);
        return opControl;
      },
    });
    const second = makeContext({ controls, trackingMode });
    const verified = makeContext({ wrapper: { current: "nuevo", original: "perro" } });
    const cleanup = makeContext({ controls, trackingMode });
    queueWrapper(first.wrapper);
    queueWrapper(first.wrapper);
    queueWrapper(verified.wrapper);
    installRuns([first.context, second.context, verified.context, cleanup.context]);
    mocks.applyAt.mockResolvedValueOnce({
      success: true,
      pendingComment: { suggestionId: "s1", tag: "stylistic:track-change:s1", content: "c" },
    });
    return { cleanup, opControl, first };
  }

  it.each(["trackAll", "off"] as const)(
    "rejects inside the wrapper, applies again and verifies with tracking %s",
    async (mode) => {
      const { cleanup, opControl, first } = successSetup(mode);
      if (mode === "off") {
        mocks.observe.mockResolvedValueOnce({
          observationStatus: "confirmed-pending",
          selectedComment: null,
        });
      }

      await new UpdateSuggestionCommand().update(suggestion(), "nuevo", "perro");

      expect(first.tracking.mode).toBe(mode);
      expect(mocks.execute).toHaveBeenCalledOnce();
      expect(mocks.applyAt).toHaveBeenCalledOnce();
      if (mode === "off") expect(mocks.insertAll).not.toHaveBeenCalled();
      else {
        expect(mocks.insertAll).toHaveBeenCalledWith([
          expect.objectContaining({ suggestionId: "s1" }),
        ]);
      }
      expect(opControl.delete).toHaveBeenCalledWith(true);
      expect(cleanup.tracking.mode).toBe(mode);
    }
  );

  /** Builds one early-failure context pair where the operation control is created then the run fails. */
  function earlyFailure(observeStatus: string | null, executeError: string | null) {
    const tag = "stylistic-update-operation:s1";
    const controls: unknown[] = [];
    const first = makeContext({
      wrapper: { current: "gato", original: "perro" },
      controls,
      onInsert: () => {
        controls.push(makeControl(tag, makeRange({ current: "perro", original: "" })));
        return controls[0];
      },
    });
    const recoveryRead = makeContext({ wrapper: { current: "gato", original: "perro" } });
    const cleanup = makeContext({ controls, trackingMode: "off" });
    queueWrapper(first.wrapper);
    queueWrapper(first.wrapper);
    queueWrapper(recoveryRead.wrapper);
    installRuns([first.context, recoveryRead.context, cleanup.context]);
    if (observeStatus) {
      mocks.observe.mockResolvedValueOnce({
        observationStatus: observeStatus,
        selectedComment: null,
      });
    }
    if (executeError) {
      mocks.execute.mockResolvedValueOnce({
        attempted: 1,
        completed: 0,
        remaining: 1,
        error: executeError,
      });
    }
  }

  it("refuses before writing when the wrapper, fresh mark, observation or executor fails", async () => {
    const missing = makeContext({ wrapper: null });
    queueWrapper(null);
    installRuns([missing.context]);
    await expect(
      new UpdateSuggestionCommand().update(suggestion(), "nuevo", "perro")
    ).rejects.toThrow("No se encontró la marca pendiente");

    const lost = makeContext({
      wrapper: { current: "gato", original: "perro" },
      onInsert: () => ({}),
    });
    queueWrapper(lost.wrapper);
    queueWrapper(null);
    installRuns([lost.context]);
    await expect(
      new UpdateSuggestionCommand().update(suggestion(), "nuevo", "perro")
    ).rejects.toThrow("No se encontró la marca tras conservar el lugar");

    earlyFailure("unobservable", null);
    await expect(
      new UpdateSuggestionCommand().update(suggestion(), "nuevo", "perro")
    ).rejects.toThrow("no expuso los cambios pendientes");

    earlyFailure(null, "boom");
    await expect(
      new UpdateSuggestionCommand().update(suggestion(), "nuevo", "perro")
    ).rejects.toThrow("boom");
    expect(mocks.applyAt).not.toHaveBeenCalled();
  });

  it("ignores cleanup and recovery-read failures after a failed update", async () => {
    const first = makeContext({
      wrapper: { current: "gato", original: "perro" },
      onInsert: () => ({}),
    });
    queueWrapper(first.wrapper);
    queueWrapper(first.wrapper);
    installRuns([first.context]);
    mocks.observe.mockResolvedValueOnce({
      observationStatus: "unobservable",
      selectedComment: null,
    });

    await expect(
      new UpdateSuggestionCommand().update(suggestion(), "nuevo", "perro")
    ).rejects.toThrow("no expuso los cambios pendientes");
  });

  it("puts the previous proposal back when apply fails and the mark is missing with an intact place", async () => {
    const tag = "stylistic-update-operation:s1";
    const controls: unknown[] = [];
    const opControl = makeControl(
      tag,
      makeRange({ current: "perro", original: "", searchHits: [{}] })
    );
    const first = makeContext({
      wrapper: { current: "gato", original: "perro" },
      controls,
      onInsert: () => {
        controls.push(opControl);
        return opControl;
      },
    });
    const apply = makeContext({ controls });
    const recoveryRead = makeContext({ controls });
    const putBack = makeContext({ controls });
    const putBackCleanup = makeContext({ controls, trackingMode: "off" });
    const finallyCleanup = makeContext({ controls, trackingMode: "off" });
    queueWrapper(first.wrapper);
    queueWrapper(first.wrapper);
    queueWrapper(null);
    installRuns([
      first.context,
      apply.context,
      recoveryRead.context,
      putBack.context,
      putBackCleanup.context,
      finallyCleanup.context,
    ]);
    const pendingComment = {
      suggestionId: "s1",
      tag: "stylistic:track-change:s1",
      content: "c",
    };
    mocks.applyAt
      .mockResolvedValueOnce({ success: false, error: "apply failed" })
      .mockResolvedValueOnce({ success: true, pendingComment });

    await expect(
      new UpdateSuggestionCommand().update(suggestion(), "nuevo", "perro")
    ).rejects.toThrow("apply failed");
    expect(mocks.applyAt).toHaveBeenCalledTimes(2);
    expect(mocks.insertAll).toHaveBeenCalledWith([pendingComment]);
  });

  it("reports a default apply failure when the command gives no message", async () => {
    successSetup("off");
    mocks.applyAt.mockReset().mockResolvedValueOnce({ success: false });
    mocks.observe.mockResolvedValueOnce({
      observationStatus: "confirmed-pending",
      selectedComment: null,
    });

    await expect(
      new UpdateSuggestionCommand().update(suggestion(), "nuevo", "perro")
    ).rejects.toThrow("No se pudo aplicar la nueva propuesta");
  });

  it("throws when the restored text changed, the anchor is ambiguous or the operation control is missing", async () => {
    const tag = "stylistic-update-operation:s1";
    const runCase = async (opRange: unknown | null) => {
      const controls: unknown[] = [];
      const first = makeContext({
        wrapper: { current: "gato", original: "perro" },
        controls,
        onInsert: () => {
          controls.push(makeControl(tag, opRange ?? makeRange({ current: "perro", original: "" })));
          return controls[0];
        },
      });
      const apply = makeContext({ controls: opRange === null ? [] : controls });
      const recoveryRead = makeContext({ wrapper: { current: "gato", original: "perro" } });
      const cleanup = makeContext({ controls: [], trackingMode: "off" });
      queueWrapper(first.wrapper);
      queueWrapper(first.wrapper);
      queueWrapper(recoveryRead.wrapper);
      installRuns([first.context, apply.context, recoveryRead.context, cleanup.context]);
      return new UpdateSuggestionCommand().update(suggestion(), "nuevo", "perro");
    };

    await expect(
      runCase(makeRange({ current: "otro", original: "", searchHits: [{}] }))
    ).rejects.toThrow("texto original bajo la propuesta cambió");
    await expect(
      runCase(makeRange({ current: "perro", original: "", searchHits: [{}, {}] }))
    ).rejects.toThrow("No se pudo ubicar el texto original");
    await expect(runCase(null)).rejects.toThrow("No se encontró el control de la operación");
  });

  it("fails verification when Word does not show the new proposal", async () => {
    const tag = "stylistic-update-operation:s1";
    const controls: unknown[] = [];
    const first = makeContext({
      wrapper: { current: "gato", original: "perro" },
      controls,
      onInsert: () => {
        controls.push(
          makeControl(tag, makeRange({ current: "perro", original: "", searchHits: [{}] }))
        );
        return controls[0];
      },
    });
    const apply = makeContext({ controls });
    const verified = makeContext({ wrapper: { current: "otro", original: "perro" } });
    const recoveryRead = makeContext({ wrapper: { current: "gato", original: "perro" } });
    const cleanup = makeContext({ controls, trackingMode: "off" });
    queueWrapper(first.wrapper);
    queueWrapper(first.wrapper);
    queueWrapper(verified.wrapper);
    queueWrapper(recoveryRead.wrapper);
    installRuns([
      first.context,
      apply.context,
      verified.context,
      recoveryRead.context,
      cleanup.context,
    ]);
    mocks.applyAt.mockResolvedValueOnce({ success: true });

    await expect(
      new UpdateSuggestionCommand().update(suggestion(), "nuevo", "perro")
    ).rejects.toThrow("Word no confirmó");
  });
});

describe("UpdateSuggestionCommand.putBack and cleanupOperation", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    delete (globalThis as unknown as { Word?: unknown }).Word;
  });

  it("applies the previous proposal at the operation control and cleans up", async () => {
    const tag = "stylistic-update-operation:s1";
    const controls = [
      makeControl(tag, makeRange({ current: "perro", original: "", searchHits: [{}] })),
    ];
    const apply = makeContext({ controls });
    const cleanup = makeContext({ controls, trackingMode: "trackAll" });
    installRuns([apply.context, cleanup.context]);
    mocks.applyAt.mockResolvedValueOnce({
      success: true,
      pendingComment: { suggestionId: "s1", tag: "stylistic:track-change:s1", content: "c" },
    });

    await expect(
      new UpdateSuggestionCommand().putBack(suggestion(), "gato", "perro")
    ).resolves.toBe(true);
    expect(mocks.applyAt).toHaveBeenCalledOnce();
    expect(mocks.insertAll).not.toHaveBeenCalled();
  });

  it("returns false for a missing control, changed place, ambiguous anchor, failed apply or host error", async () => {
    const tag = "stylistic-update-operation:s1";
    const missing = makeContext({ controls: [] });
    const changed = makeContext({
      controls: [makeControl(tag, makeRange({ current: "otro", original: "", searchHits: [{}] }))],
    });
    const ambiguous = makeContext({
      controls: [
        makeControl(tag, makeRange({ current: "perro", original: "", searchHits: [{}, {}] })),
      ],
    });
    const failedApply = makeContext({
      controls: [makeControl(tag, makeRange({ current: "perro", original: "", searchHits: [{}] }))],
    });
    installRuns([missing.context, changed.context, ambiguous.context, failedApply.context]);
    mocks.applyAt.mockResolvedValueOnce({ success: false });

    const command = new UpdateSuggestionCommand();
    await expect(command.putBack(suggestion(), "gato", "perro")).resolves.toBe(false);
    await expect(command.putBack(suggestion(), "gato", "perro")).resolves.toBe(false);
    await expect(command.putBack(suggestion(), "gato", "perro")).resolves.toBe(false);
    await expect(command.putBack(suggestion(), "gato", "perro")).resolves.toBe(false);
    installRuns([]);
    await expect(command.putBack(suggestion(), "gato", "perro")).resolves.toBe(false);
  });

  it("cleans up with tracking off already set or turned off and restored", async () => {
    const tag = "stylistic-update-operation:s1";
    const offControl = makeControl(tag, makeRange({ current: "perro", original: "" }));
    const onControl = makeControl(tag, makeRange({ current: "perro", original: "" }));
    const offContext = makeContext({ controls: [offControl], trackingMode: "off" });
    const onContext = makeContext({ controls: [onControl], trackingMode: "trackAll" });
    const empty = makeContext({ controls: [] });
    installRuns([offContext.context, onContext.context, empty.context]);

    const command = new UpdateSuggestionCommand();
    await command.cleanupOperation(suggestion());
    await command.cleanupOperation(suggestion());
    await command.cleanupOperation(suggestion());

    expect(offControl.delete).toHaveBeenCalledWith(true);
    expect(onControl.delete).toHaveBeenCalledWith(true);
    expect(onContext.tracking.mode).toBe("trackAll");
  });
});
