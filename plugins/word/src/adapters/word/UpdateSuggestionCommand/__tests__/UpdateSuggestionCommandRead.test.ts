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

setLocateMock(mocks.locate);

describe("UpdateSuggestionCommand.readMark", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    delete (globalThis as unknown as { Word?: unknown }).Word;
  });

  it("reads replace, changed original and bold, italic and plain formatting marks", async () => {
    const replace = makeContext({ wrapper: { current: "nuevo\r", original: "perro\r" } });
    const changed = makeContext({ wrapper: { current: "gato", original: "otro" } });
    const bold = makeContext({ wrapper: { current: "perro", original: "perro", bold: true } });
    const italic = makeContext({ wrapper: { current: "perro", original: "perro", italic: true } });
    const plain = makeContext({ wrapper: { current: "perro", original: "perro" } });
    const noInner = makeContext({
      wrapper: { current: "perro", original: "perro" },
      noInner: true,
    });
    const deleted = makeContext({ wrapper: { current: "perro", original: "perro" } });
    [replace, changed, bold, italic, plain, noInner, deleted].forEach((made) =>
      queueWrapper(made.wrapper)
    );
    installRuns([
      replace.context,
      changed.context,
      bold.context,
      italic.context,
      plain.context,
      noInner.context,
      deleted.context,
    ]);
    mocks.findComment.mockResolvedValueOnce({ comment: {} }).mockResolvedValue(null);

    const command = new UpdateSuggestionCommand();
    await expect(command.readMark(suggestion())).resolves.toEqual({
      present: true,
      proposal: "nuevo",
      originalText: "perro",
      original: "intact",
      hasComment: true,
    });
    expect((await command.readMark(suggestion())).original).toBe("intact");
    expect((await command.readMark(suggestion({ suggestedText: "**perro**" }))).proposal).toBe(
      "perro"
    );
    expect((await command.readMark(suggestion({ suggestedText: "*perro*" }))).proposal).toBe(
      "perro"
    );
    expect((await command.readMark(suggestion({ suggestedText: "**perro**" }))).proposal).toBe(
      "perro"
    );
    expect((await command.readMark(suggestion())).proposal).toBeUndefined();
    expect((await command.readMark(suggestion({ suggestedText: "" }))).proposal).toBe("");
  });

  it("reads comment-only marks and reports a missing one", async () => {
    const present = makeContext({ controls: [] });
    const commentControl = makeControl(
      "stylistic:comment-only:s1",
      makeRange({ current: "perro", original: "" })
    );
    present.context.document.contentControls.getByTag = vi.fn(() => ({
      load: vi.fn(),
      items: [commentControl],
      getFirstOrNullObject: vi.fn(() => ({
        ...commentControl,
        isNullObject: false,
        load: vi.fn(),
      })),
    }));
    const absent = makeContext({ controls: [] });
    installRuns([present.context, present.context, absent.context]);
    mocks.findComment
      .mockResolvedValueOnce({ comment: {} })
      .mockResolvedValueOnce(null)
      .mockResolvedValue(null);
    const target = suggestion({ type: "comment-only", suggestedText: undefined });

    const command = new UpdateSuggestionCommand();
    await expect(command.readMark(target)).resolves.toEqual({
      present: true,
      originalText: "perro",
      original: "intact",
      hasComment: true,
    });
    commentControl.text = "otro";
    await expect(command.readMark(target)).resolves.toEqual({
      present: true,
      originalText: "otro",
      original: "intact",
      hasComment: false,
    });
    await expect(command.readMark(target)).resolves.toEqual({
      present: false,
      original: "unknown",
    });
  });

  it("reads the operation control when the mark is missing, and reports unknown without one", async () => {
    const tag = "stylistic-update-operation:s1";
    const intact = makeContext({
      controls: [makeControl(tag, makeRange({ current: "perro\r", original: "" }))],
    });
    const changed = makeContext({
      controls: [makeControl(tag, makeRange({ current: "otro", original: "" }))],
    });
    const missing = makeContext({});
    queueWrapper(null);
    queueWrapper(null);
    queueWrapper(null);
    installRuns([intact.context, changed.context, missing.context]);

    const command = new UpdateSuggestionCommand();
    await expect(command.readMark(suggestion())).resolves.toEqual({
      present: false,
      originalText: "perro",
      original: "intact",
    });
    await expect(command.readMark(suggestion())).resolves.toEqual({
      present: false,
      originalText: "otro",
      original: "changed",
    });
    await expect(command.readMark(suggestion())).resolves.toEqual({
      present: false,
      original: "unknown",
    });
  });
});
