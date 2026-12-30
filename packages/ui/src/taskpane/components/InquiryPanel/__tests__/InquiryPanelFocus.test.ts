import type { AskInquiry, InquiryReply } from "@stylistic/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getByTestId, type AnyElement } from "../../../__tests__/ElementTreeTestHelper";
import { flushPromises } from "../../../__tests__/HookRuntimeTestHelper";

vi.mock("@fluentui/react-components", () => ({
  makeStyles: () => () =>
    new Proxy({}, { get: (_target, key) => (typeof key === "string" ? key : "") }),
  mergeClasses: (...classes: unknown[]) =>
    classes
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" "),
  tokens: new Proxy({}, { get: () => "" }),
}));

// The real store and its actions; only the React subscription is replaced by a plain read.
vi.mock("../../../ResultsPanelStore", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../ResultsPanelStore")>();
  return {
    ...actual,
    useResultsPanelStore: (
      selector: (state: ReturnType<typeof actual.getResultsPanelState>) => unknown
    ) => selector(actual.getResultsPanelState()),
  };
});

import { resetResultsPanelState } from "../../../ResultsPanelStore";
import { deferred, open, render, textOf, write } from "./InquiryPanelTestHelper";

/** Attaches a fake field to the question drawn in the tree and clears the mount focus call. */
function attachField(tree: AnyElement): { focus: ReturnType<typeof vi.fn> } {
  const question = getByTestId(tree, "inquiry-question");
  const field = { focus: vi.fn() };
  (question as unknown as { ref?: (element: unknown) => void }).ref?.(field);
  field.focus.mockClear();
  return field;
}

describe("InquiryPanel focus while sending", () => {
  beforeEach(() => {
    resetResultsPanelState();
  });

  afterEach(() => {
    resetResultsPanelState();
  });

  it("puts focus on the question when sending with the button, keeps it while waiting and after an error", async () => {
    const late = deferred<InquiryReply>();
    const inquire = vi.fn<AskInquiry>().mockReturnValue(late.promise);
    await open(inquire);
    write("¿Por qué?");
    const panel = render();
    const field = attachField(panel.current);

    getByTestId(panel.current, "inquiry-send").props.onClick();
    expect(field.focus).toHaveBeenCalledTimes(1);

    const waiting = render().current;
    expect(getByTestId(waiting, "inquiry-send").props.disabled).toBe(true);
    expect(field.focus).toHaveBeenCalledTimes(1);

    late.reject(new Error("offline"));
    await flushPromises();
    const failed = render().current;
    expect(textOf(getByTestId(failed, "inquiry-error"))).toBe(
      "No se pudo obtener la respuesta. Puedes volver a intentarlo."
    );
    expect(field.focus).toHaveBeenCalledTimes(1);
  });

  it("keeps focus where it is when sending with Enter", async () => {
    const inquire = vi.fn<AskInquiry>().mockResolvedValue({ threadId: "t", answer: "Sí." });
    await open(inquire);
    write("¿Por qué?");
    const panel = render();
    const field = attachField(panel.current);
    const question = getByTestId(panel.current, "inquiry-question");

    question.props.onKeyDown({ key: "Enter", shiftKey: false, preventDefault: vi.fn() });
    expect(inquire).toHaveBeenCalledTimes(1);
    expect(field.focus).not.toHaveBeenCalled();
    await flushPromises();
    render();
    expect(field.focus).not.toHaveBeenCalled();
  });

  it("does not take focus back while waiting or on an error after the author moved elsewhere", async () => {
    const late = deferred<InquiryReply>();
    const inquire = vi.fn<AskInquiry>().mockReturnValue(late.promise);
    await open(inquire);
    write("¿Por qué?");
    const panel = render();
    const field = attachField(panel.current);

    getByTestId(panel.current, "inquiry-send").props.onClick();
    expect(field.focus).toHaveBeenCalledTimes(1);
    field.focus.mockClear();

    render();
    late.reject(new Error("offline"));
    await flushPromises();
    render();
    expect(field.focus).not.toHaveBeenCalled();
  });
});
