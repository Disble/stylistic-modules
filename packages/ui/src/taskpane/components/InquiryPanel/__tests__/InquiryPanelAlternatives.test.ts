import type { AskInquiry, InquiryAlternatives, InquiryReply } from "@stylistic/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  findByTestId,
  findElements,
  getByTestId,
  type AnyElement,
} from "../../../__tests__/ElementTreeTestHelper";

vi.mock("@fluentui/react-components", () => ({
  makeStyles: () => () =>
    new Proxy({}, { get: (_target, key) => (typeof key === "string" ? key : "") }),
  mergeClasses: (...classes: unknown[]) =>
    classes
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" "),
  tokens: new Proxy({}, { get: () => "" }),
}));

/** Counter shared by the mocked alternatives identifier hook. */
const alternativeIds = vi.hoisted(() => ({ next: 0 }));
vi.mock("../../InquiryAlternatives/InquiryAlternatives.hooks", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../InquiryAlternatives/InquiryAlternatives.hooks")>();
  return {
    ...actual,
    useAlternativeId: () => `inquiry-turn-${++alternativeIds.next}`,
  };
});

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
import { ask, open, render, textOf } from "./InquiryPanelTestHelper";

/** Alternatives with two options, a title and a line break kept inside the second option. */
const ALTERNATIVES: InquiryAlternatives = {
  title: "Otras formas",
  options: [
    { intent: "Mantiene el tono.", text: "texto nuevo" },
    { intent: "Es más breve.", text: "Primera línea\nSegunda línea" },
  ],
};

/** The reply of a hub that carries alternatives and a source. */
const ALTERNATIVES_REPLY: InquiryReply = {
  threadId: "t",
  answer: "Respuesta [1].",
  sources: [
    { number: 1, title: "Manual sintético", url: "https://example.org/1", kind: "specialist" },
  ],
  alternatives: ALTERNATIVES,
};

/** Position of the first element with the given test id in document order. */
function positionOf(tree: AnyElement, testId: string): number {
  const index = findElements(tree, () => true).findIndex(
    (element) => element.props["data-testid"] === testId
  );
  if (index < 0) {
    throw new Error(`No element with data-testid "${testId}" was found.`);
  }
  return index;
}

describe("InquiryPanel alternatives", () => {
  beforeEach(() => {
    resetResultsPanelState();
  });

  afterEach(() => {
    resetResultsPanelState();
  });

  it("draws the title, intent and full text between the answer and the sources, keeping line breaks", async () => {
    await open(vi.fn<AskInquiry>().mockResolvedValue(ALTERNATIVES_REPLY));
    await ask("¿Otra forma?");
    const tree = render().current;

    expect(positionOf(tree, "inquiry-cited")).toBeLessThan(
      positionOf(tree, "inquiry-alternatives")
    );
    expect(positionOf(tree, "inquiry-alternatives")).toBeLessThan(
      positionOf(tree, "inquiry-sources-toggle")
    );
    const options = findByTestId(tree, "inquiry-alternative");
    expect(options).toHaveLength(2);
    const title = findElements(tree, (element) => element.type === "h3").find(
      (element) => textOf(element) === "Otras formas"
    );
    expect(title).toBeDefined();
    expect(findByTestId(tree, "inquiry-alternative-intent").map(textOf)).toEqual([
      "Mantiene el tono.",
      "Es más breve.",
    ]);
    expect(
      findByTestId(tree, "inquiry-alternative-text").map((node) => node.props.children)
    ).toEqual(["texto nuevo", "Primera línea\nSegunda línea"]);
  });

  it("starts closed, opens one option without touching the other, keeps each base and leaves focus in place", async () => {
    await open(vi.fn<AskInquiry>().mockResolvedValue(ALTERNATIVES_REPLY));
    await ask("¿Otra forma?");
    const panel = render();
    const question = getByTestId(panel.current, "inquiry-question");
    const field = { focus: vi.fn() };
    (question as unknown as { ref?: (element: unknown) => void }).ref?.(field);
    field.focus.mockClear();

    let tree = panel.current;
    expect(
      findByTestId(tree, "inquiry-differences-toggle").map(
        (toggle) => toggle.props["aria-expanded"]
      )
    ).toEqual([false, false]);
    expect(findByTestId(tree, "inquiry-differences")).toHaveLength(0);
    expect(
      findByTestId(tree, "inquiry-differences-toggle").every(
        (toggle) => toggle.props.type === "button"
      )
    ).toBe(true);

    findByTestId(tree, "inquiry-differences-toggle")[0].props.onClick();
    tree = panel.current;
    expect(
      findByTestId(tree, "inquiry-differences-toggle").map(
        (toggle) => toggle.props["aria-expanded"]
      )
    ).toEqual([true, false]);
    let options = findByTestId(tree, "inquiry-alternative");
    expect(findByTestId(options[0], "inquiry-differences")).toHaveLength(1);
    expect(findByTestId(options[1], "inquiry-differences")).toHaveLength(0);
    expect(getByTestId(options[0], "inquiry-base-original").props["aria-pressed"]).toBe(false);
    expect(getByTestId(options[0], "inquiry-base-initial").props["aria-pressed"]).toBe(true);
    expect(
      [
        getByTestId(options[0], "inquiry-base-original"),
        getByTestId(options[0], "inquiry-base-initial"),
      ].every((chip) => chip.props.type === "button")
    ).toBe(true);
    expect(elementText(findElements(options[0], (element) => element.type === "del")[0])).toBe(
      "[se quita: sugerido]"
    );
    expect(elementText(findElements(options[0], (element) => element.type === "ins")[0])).toBe(
      "[se añade: nuevo]"
    );
    expect(field.focus).not.toHaveBeenCalled();

    getByTestId(options[0], "inquiry-base-original").props.onClick();
    tree = panel.current;
    options = findByTestId(tree, "inquiry-alternative");
    expect(getByTestId(options[0], "inquiry-base-original").props["aria-pressed"]).toBe(true);
    expect(getByTestId(options[0], "inquiry-base-initial").props["aria-pressed"]).toBe(false);
    expect(elementText(findElements(options[0], (element) => element.type === "del")[0])).toBe(
      "[se quita: original]"
    );
    expect(field.focus).not.toHaveBeenCalled();

    findByTestId(tree, "inquiry-differences-toggle")[0].props.onClick();
    tree = panel.current;
    expect(
      findByTestId(findByTestId(tree, "inquiry-alternative")[0], "inquiry-differences")
    ).toHaveLength(0);
    findByTestId(tree, "inquiry-differences-toggle")[1].props.onClick();
    tree = panel.current;
    options = findByTestId(tree, "inquiry-alternative");
    expect(findByTestId(options[0], "inquiry-differences")).toHaveLength(0);
    expect(findByTestId(options[1], "inquiry-differences")).toHaveLength(1);
    expect(getByTestId(options[1], "inquiry-base-initial").props["aria-pressed"]).toBe(true);

    findByTestId(tree, "inquiry-differences-toggle")[1].props.onClick();
    findByTestId(panel.current, "inquiry-differences-toggle")[0].props.onClick();
    tree = panel.current;
    expect(
      getByTestId(findByTestId(tree, "inquiry-alternative")[0], "inquiry-base-original").props[
        "aria-pressed"
      ]
    ).toBe(true);
    expect(field.focus).not.toHaveBeenCalled();
  });

  it("never offers Usar esta alternativa", async () => {
    await open(vi.fn<AskInquiry>().mockResolvedValue(ALTERNATIVES_REPLY));
    await ask("¿Otra forma?");
    const tree = render().current;

    expect(textOf(tree)).not.toContain("Usar esta alternativa");
    expect(textOf(tree)).not.toContain("Abrir");
  });

  it("draws a turn without alternatives exactly as before, with nothing extra", async () => {
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({
        threadId: "t",
        answer: "Respuesta [1].",
        sources: ALTERNATIVES_REPLY.sources,
      })
    );
    await ask("¿Por qué?");
    const tree = render().current;

    expect(findByTestId(tree, "inquiry-alternatives")).toHaveLength(0);
    expect(findByTestId(tree, "inquiry-differences-toggle")).toHaveLength(0);
    expect(textOf(tree)).not.toContain("Ver diferencias");
    expect(findByTestId(tree, "inquiry-cited").map(textOf).join("\n")).toBe("Respuesta[1].");
    expect(findByTestId(tree, "inquiry-sources-toggle")).toHaveLength(1);
  });
});

/** Text of one element as a reader would get it. */
function elementText(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(elementText).join("");
  }
  if (value && typeof value === "object" && "props" in value) {
    const element = value as AnyElement;
    return elementText(element.props.children);
  }
  return "";
}
