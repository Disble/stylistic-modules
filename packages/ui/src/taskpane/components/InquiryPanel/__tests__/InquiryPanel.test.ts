import type { AskInquiry } from "@stylistic/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  findByTestId,
  findElements,
  getByTestId,
  type AnyElement,
} from "../../../__tests__/ElementTreeTestHelper";
import { flushPromises, renderHook } from "../../../__tests__/HookRuntimeTestHelper";
import { deferred, makeSuggestion } from "../../../__tests__/TaskpaneTestHelper";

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

import {
  getResultsPanelState,
  openResultsPanelInquiry,
  refreshResultsPanelInquiries,
  resetResultsPanelState,
  restoreResultsPanel,
} from "../../../ResultsPanelStore";
import type { ResultsPanelDeps } from "../../../SuggestionCardRenderer";
import { InquiryReference } from "../../InquiryReference";
import { InquiryPanel } from "../InquiryPanel";

/** Shows a review with one pending card and opens its inquiry over the given transport. */
async function open(
  inquire: AskInquiry,
  canInquire: () => Promise<boolean> = () => Promise.resolve(true)
): Promise<void> {
  const inquiries = { canInquire, inquire };
  restoreResultsPanel(
    [
      {
        analysisId: "analysis-1",
        recordedAt: "2026-12-09T10:00:00.000Z",
        isSelection: false,
        suggestion: makeSuggestion({ id: "a" }),
        review: { kind: "pending" },
      },
    ],
    { inquiries } as unknown as ResultsPanelDeps
  );
  await flushPromises();
  openResultsPanelInquiry("a");
}

/** Renders the panel as the store is now. */
function render() {
  return renderHook(() => InquiryPanel() as AnyElement).result;
}

/** The reference to the card inside a rendered panel. */
function referenceOf(tree: AnyElement): AnyElement {
  const [reference] = findElements(tree, (element) => element.type === InquiryReference);
  return reference;
}

/** Writes a question in the panel. */
function write(question: string): void {
  getByTestId(render().current, "inquiry-question").props.onChange({}, { value: question });
}

/** Presses a key in the question field and says whether the browser's own action was stopped. */
function press(key: string, shiftKey = false): boolean {
  const preventDefault = vi.fn();
  getByTestId(render().current, "inquiry-question").props.onKeyDown({
    key,
    shiftKey,
    preventDefault,
  });
  return preventDefault.mock.calls.length > 0;
}

/** Writes a question, sends it with Enter and waits for the hub's answer. */
async function ask(question: string): Promise<void> {
  write(question);
  press("Enter");
  await flushPromises();
}

/** The text of every part with the given test id. */
function textsOf(testId: string): unknown[] {
  return findByTestId(render().current, testId).map((element) => element.props.children);
}

describe("InquiryPanel", () => {
  beforeEach(() => {
    resetResultsPanelState();
  });

  afterEach(() => {
    resetResultsPanelState();
  });

  it("renders nothing while no inquiry is open", () => {
    expect(render().current).toBeNull();
  });

  it("opens on the reference and a labeled, focused question, with nothing sent", async () => {
    const inquire = vi.fn<AskInquiry>();
    await open(inquire);
    const tree = render().current;
    const [field] = findElements(
      tree,
      (element) => element.props.label === "Pregunta sobre este cambio"
    );
    const question = getByTestId(field, "inquiry-question");
    const textarea = { focus: vi.fn() };
    (question as unknown as { ref: (element: unknown) => void }).ref(textarea);

    expect(referenceOf(tree).props).toMatchObject({ card: { id: "a" }, isOpen: true });
    expect(textarea.focus).toHaveBeenCalledTimes(1);
    expect(getByTestId(tree, "inquiry-send").props).toMatchObject({
      children: "Enviar",
      disabledFocusable: true,
    });
    expect(inquire).not.toHaveBeenCalled();
  });

  it("limits the question to what the hub takes, so no longer draft can be pasted", async () => {
    await open(vi.fn<AskInquiry>());

    expect(getByTestId(render().current, "inquiry-question").props.maxLength).toBe(4000);
  });

  it("folds and unfolds the reference when the author asks, without touching the draft", async () => {
    await open(vi.fn<AskInquiry>());
    write("A medias");
    const panel = render();

    referenceOf(panel.current).props.onToggle();
    expect(referenceOf(panel.current).props.isOpen).toBe(false);

    referenceOf(panel.current).props.onToggle();
    expect(referenceOf(panel.current).props.isOpen).toBe(true);
    expect(getByTestId(panel.current, "inquiry-question").props.value).toBe("A medias");
  });

  it("starts folded on a conversation already begun, and the author can unfold it", async () => {
    await open(vi.fn<AskInquiry>().mockResolvedValue({ threadId: "t", answer: "Sí." }));
    await ask("¿Por qué?");
    const reopened = render();
    expect(referenceOf(reopened.current).props.isOpen).toBe(false);

    referenceOf(reopened.current).props.onToggle();

    expect(referenceOf(reopened.current).props.isOpen).toBe(true);
    expect(findByTestId(reopened.current, "inquiry-exchange")).toHaveLength(1);
  });

  it("sends with Enter, breaks the line with Shift+Enter, and ignores an empty question", async () => {
    const inquire = vi.fn<AskInquiry>().mockResolvedValue({ threadId: "t", answer: "Sí." });
    await open(inquire);

    expect(press("Enter")).toBe(true);
    write("¿Por qué?");
    expect(press("Enter", true)).toBe(false);
    expect(press("a")).toBe(false);
    expect(inquire).not.toHaveBeenCalled();

    expect(press("Enter")).toBe(true);
    expect(inquire).toHaveBeenCalledTimes(1);
  });

  it("disables Enviar and ignores Enter or clicks while access is undecided or refused, then sends only on request after a regrant", async () => {
    const inquire = vi.fn<AskInquiry>().mockResolvedValue({ threadId: "t", answer: "Sí." });
    let deny: (allowed: boolean) => void = () => undefined;
    let regrant: (allowed: boolean) => void = () => undefined;
    const canInquire = vi
      .fn<() => Promise<boolean>>()
      .mockResolvedValueOnce(true)
      .mockReturnValueOnce(new Promise<boolean>((resolve) => (deny = resolve)))
      .mockReturnValueOnce(new Promise<boolean>((resolve) => (regrant = resolve)));
    await open(inquire, canInquire);
    write("¿Por qué?");

    refreshResultsPanelInquiries();
    const pending = render();
    expect(getByTestId(pending.current, "inquiry-send").props.disabledFocusable).toBe(true);
    press("Enter");
    getByTestId(pending.current, "inquiry-send").props.onClick();
    expect(inquire).not.toHaveBeenCalled();

    deny(false);
    await flushPromises();
    const denied = render();
    expect(getByTestId(denied.current, "inquiry-send").props.disabledFocusable).toBe(true);
    press("Enter");
    getByTestId(denied.current, "inquiry-send").props.onClick();
    expect(inquire).not.toHaveBeenCalled();
    expect(getByTestId(denied.current, "inquiry-question").props.value).toBe("¿Por qué?");

    refreshResultsPanelInquiries();
    press("Enter");
    expect(inquire).not.toHaveBeenCalled();
    regrant(true);
    await flushPromises();
    const granted = render();
    expect(getByTestId(granted.current, "inquiry-send").props.disabledFocusable).toBe(false);
    expect(getByTestId(granted.current, "inquiry-question").props.value).toBe("¿Por qué?");
    expect(inquire).not.toHaveBeenCalled();
    getByTestId(granted.current, "inquiry-send").props.onClick();
    expect(inquire).toHaveBeenCalledTimes(1);
  });

  it("shows the question and the waiting while the hub answers, keeping the field in place", async () => {
    const late = deferred<{ threadId: string; answer: string }>();
    await open(() => late.promise);
    write(" ¿Por qué? ");

    const panel = render();
    getByTestId(panel.current, "inquiry-send").props.onClick();

    expect(textsOf("inquiry-asked")).toEqual(["¿Por qué?"]);
    expect(findByTestId(render().current, "inquiry-waiting")).toHaveLength(1);
    expect(getByTestId(render().current, "inquiry-question").props).toMatchObject({
      readOnly: true,
      value: "",
    });
    expect(referenceOf(panel.current).props.isOpen).toBe(false);

    late.resolve({ threadId: "t", answer: "<b>Se repite.</b>\nDos veces." });
    await flushPromises();

    expect(findByTestId(render().current, "inquiry-waiting")).toHaveLength(0);
    expect(textsOf("inquiry-asked")).toEqual(["¿Por qué?"]);
    expect(textsOf("inquiry-answer")).toEqual(["<b>Se repite.</b>\nDos veces."]);
  });

  it("adds each follow-up below and brings it into view", async () => {
    const inquire = vi
      .fn<AskInquiry>()
      .mockResolvedValueOnce({ threadId: "t", answer: "Uno." })
      .mockResolvedValueOnce({ threadId: "t", answer: "Dos." });
    await open(inquire);
    await ask("¿Primera?");
    await ask("¿Segunda?");
    const exchange = { scrollIntoView: vi.fn() };
    const [, last] = findByTestId(render().current, "inquiry-exchange");
    (last as unknown as { ref: (element: unknown) => void }).ref(exchange);

    expect(textsOf("inquiry-answer")).toEqual(["Uno.", "Dos."]);
    expect(exchange.scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
    expect(inquire).toHaveBeenLastCalledWith({ threadId: "t", question: "¿Segunda?" });
  });

  it("says the question failed and leaves the exact text ready to send again", async () => {
    await open(() => Promise.reject(new Error("offline")));
    await ask(" ¿Por qué? ");
    const tree = render().current;

    expect(getByTestId(tree, "inquiry-error").props).toMatchObject({
      children: "No se pudo obtener la respuesta. Puedes volver a intentarlo.",
      role: "alert",
    });
    expect(getByTestId(tree, "inquiry-question").props).toMatchObject({
      readOnly: false,
      value: " ¿Por qué? ",
    });
    expect(getByTestId(tree, "inquiry-send").props.disabledFocusable).toBe(false);
    expect(findByTestId(tree, "inquiry-exchange")).toHaveLength(0);
  });

  it("returns to the card with the back button or Escape, from any part of the panel", async () => {
    await open(vi.fn<AskInquiry>());
    const tree = render().current;
    const [back] = findElements(
      tree,
      (element) => element.props["aria-label"] === "Volver a la tarjeta"
    );
    back.props.onClick();
    expect(getResultsPanelState()).toMatchObject({ inquiry: undefined, inquiryReturnCardId: "a" });

    openResultsPanelInquiry("a");
    render().current.props.onKeyDown({ key: "a" });
    expect(getResultsPanelState().inquiry).toBeDefined();
    render().current.props.onKeyDown({ key: "Escape" });
    expect(getResultsPanelState().inquiry).toBeUndefined();
  });
});
