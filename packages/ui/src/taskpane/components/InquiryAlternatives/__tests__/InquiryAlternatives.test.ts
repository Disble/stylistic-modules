import * as React from "react";
import { describe, expect, it, vi } from "vitest";
vi.mock("@fluentui/react-components", () => ({
  makeStyles: () => () =>
    new Proxy({}, { get: (_target, key) => (typeof key === "string" ? key : "") }),
  mergeClasses: (...classes: unknown[]) =>
    classes
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" "),
  tokens: new Proxy({}, { get: () => "" }),
}));

/** Counter shared by the mocked React `useId`. */
const idState = vi.hoisted(() => ({ next: 0 }));
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  const useTestId = (): string => `test-${++idState.next}`;
  return {
    ...actual,
    useId: useTestId,
    default: { ...actual, useId: useTestId },
  };
});
import {
  findByTestId,
  findElements,
  getByTestId,
  type AnyElement,
} from "../../../__tests__/ElementTreeTestHelper";
import { InquiryAlternatives } from "../InquiryAlternatives";
import type { InquiryAlternativesProps } from "../InquiryAlternatives.types";

/** A card with both texts, so the two bases are available. */
const CARD: InquiryAlternativesProps["card"] = {
  type: "track-change",
  anchor: "texto original",
  suggestedText: "texto sugerido",
};

/** Two options with line breaks and an HTML-looking text that must stay text. */
const ALTERNATIVES: InquiryAlternativesProps["alternatives"] = {
  title: "Otras formas",
  options: [
    { intent: "Mantiene el tono.", text: "Primera línea\nSegunda línea" },
    { intent: "Es más breve.", text: "<b>No es HTML</b>\nSigue igual." },
  ],
};

/** Renders the component directly with the state the test asks for. */
function render(overrides: Partial<InquiryAlternativesProps> = {}): AnyElement {
  return InquiryAlternatives({
    alternatives: ALTERNATIVES,
    card: CARD,
    isOpen: () => false,
    baseOf: () => undefined,
    onToggle: vi.fn(),
    onSelectBase: vi.fn(),
    ...overrides,
  }) as AnyElement;
}

/** The visible text of a rendered element tree, ignoring the hidden screen-reader pieces. */
function visibleText(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(visibleText).join("");
  }
  if (React.isValidElement<Record<string, unknown>>(value)) {
    const className = value.props.className;
    if (typeof className === "string" && className.includes("srOnly")) {
      return "";
    }
    return visibleText(value.props.children);
  }
  return "";
}

describe("InquiryAlternatives", () => {
  it("draws the title, then one box per option with its intent and full text as text nodes", () => {
    const tree = render();
    const section = getByTestId(tree, "inquiry-alternatives");
    const [title, list] = React.Children.toArray(section.props.children) as AnyElement[];

    expect(title.type).toBe("h3");
    expect(title.props.children).toBe("Otras formas");
    expect(list.type).toBe("ul");

    const options = findByTestId(tree, "inquiry-alternative");
    expect(options).toHaveLength(2);
    expect(
      findByTestId(options[0], "inquiry-alternative-intent").map((node) => node.props.children)
    ).toEqual(["Mantiene el tono."]);
    expect(
      findByTestId(options[0], "inquiry-alternative-text").map((node) => node.props.children)
    ).toEqual(["Primera línea\nSegunda línea"]);
    expect(
      findByTestId(options[1], "inquiry-alternative-intent").map((node) => node.props.children)
    ).toEqual(["Es más breve."]);
    expect(
      findByTestId(options[1], "inquiry-alternative-text").map((node) => node.props.children)
    ).toEqual(["<b>No es HTML</b>\nSigue igual."]);
    expect(findElements(options[1], (element) => element.type === "b")).toHaveLength(0);
  });

  it("keeps the differences closed by default with a chevron toggle", () => {
    const tree = render();
    const toggles = findByTestId(tree, "inquiry-differences-toggle");

    expect(toggles).toHaveLength(2);
    expect(toggles.map((toggle) => toggle.props.children[0])).toEqual([
      "Ver diferencias",
      "Ver diferencias",
    ]);
    expect(toggles.map((toggle) => toggle.props["aria-expanded"])).toEqual([false, false]);
    expect(
      toggles.every((toggle) => toggle.type === "button" && toggle.props.type === "button")
    ).toBe(true);
    expect(findByTestId(tree, "inquiry-differences")).toHaveLength(0);
  });

  it("gives every toggle the intent description and, when open, the comparison block it controls", () => {
    const tree = render({ isOpen: (index) => index === 0 });
    const options = findByTestId(tree, "inquiry-alternative");
    const firstIntent = getByTestId(options[0], "inquiry-alternative-intent");
    const secondIntent = getByTestId(options[1], "inquiry-alternative-intent");
    const firstToggle = getByTestId(options[0], "inquiry-differences-toggle");
    const secondToggle = getByTestId(options[1], "inquiry-differences-toggle");

    expect(typeof firstIntent.props.id).toBe("string");
    expect(firstIntent.props.id.length).toBeGreaterThan(0);
    expect(secondIntent.props.id.length).toBeGreaterThan(0);
    expect(firstIntent.props.id).not.toBe(secondIntent.props.id);
    expect(firstToggle.props["aria-describedby"]).toBe(firstIntent.props.id);
    expect(secondToggle.props["aria-describedby"]).toBe(secondIntent.props.id);
    expect(firstToggle.props["aria-controls"]).toBe(
      getByTestId(options[0], "inquiry-differences").props.id
    );
    expect(secondToggle.props["aria-controls"]).toBeUndefined();

    const otherTree = render({ isOpen: () => false });
    const otherIds = findByTestId(otherTree, "inquiry-alternative-intent").map(
      (intent) => intent.props.id
    );
    const allIds = [firstIntent.props.id, secondIntent.props.id, ...otherIds];
    expect(new Set(allIds).size).toBe(allIds.length);
  });

  it("draws the open differences of only the option asked for and keeps each base", () => {
    const tree = render({
      isOpen: (index) => index === 0,
      baseOf: (index) => (index === 0 ? "original" : undefined),
    });

    const toggles = findByTestId(tree, "inquiry-differences-toggle");
    expect(toggles.map((toggle) => toggle.props["aria-expanded"])).toEqual([true, false]);
    expect(findByTestId(tree, "inquiry-differences")).toHaveLength(1);

    const group = getByTestId(tree, "inquiry-differences-bases");
    expect(group.props.role).toBe("group");
    expect(group.props["aria-label"]).toBe("Comparar con");
    expect(getByTestId(tree, "inquiry-base-original").props["aria-pressed"]).toBe(true);
    expect(getByTestId(tree, "inquiry-base-initial").props["aria-pressed"]).toBe(false);
  });

  it("offers both chips with the initial suggestion chosen first when the card has both texts", () => {
    const tree = render({ isOpen: () => true });
    const option = findByTestId(tree, "inquiry-alternative")[0];

    expect(getByTestId(option, "inquiry-base-original").props.children).toBe("Original");
    expect(getByTestId(option, "inquiry-base-initial").props.children).toBe("Sugerencia inicial");
    expect(getByTestId(option, "inquiry-base-original").props["aria-pressed"]).toBe(false);
    expect(getByTestId(option, "inquiry-base-initial").props["aria-pressed"]).toBe(true);
  });

  it("has no initial suggestion chip when the suggestion deletes the text", () => {
    const tree = render({
      card: { ...CARD, suggestedText: "" },
      isOpen: () => true,
    });

    const option = findByTestId(tree, "inquiry-alternative")[0];
    expect(getByTestId(option, "inquiry-base-original").props["aria-pressed"]).toBe(true);
    expect(findByTestId(option, "inquiry-base-initial")).toHaveLength(0);
    expect(textOfVisible(tree)).not.toContain("Sugerencia inicial");
  });

  it("keeps one chosen chip when only one base exists", () => {
    const withoutSuggestion = render({
      card: { ...CARD, type: "comment-only", suggestedText: undefined },
      isOpen: () => true,
    });
    const suggestionOption = findByTestId(withoutSuggestion, "inquiry-alternative")[0];
    expect(getByTestId(suggestionOption, "inquiry-base-original").props["aria-pressed"]).toBe(true);
    expect(findByTestId(suggestionOption, "inquiry-base-initial")).toHaveLength(0);

    const withoutOriginal = render({
      card: { ...CARD, original: "", anchor: "", suggestedText: "Solo nueva" },
      isOpen: () => true,
    });
    const originalOption = findByTestId(withoutOriginal, "inquiry-alternative")[0];
    expect(findByTestId(originalOption, "inquiry-base-original")).toHaveLength(0);
    expect(getByTestId(originalOption, "inquiry-base-initial").props["aria-pressed"]).toBe(true);
  });

  it("draws no toggle when the card has no base text", () => {
    const tree = render({
      card: { ...CARD, original: "", anchor: "", suggestedText: "" },
    });
    const section = getByTestId(tree, "inquiry-alternatives");

    expect(findByTestId(tree, "inquiry-differences-toggle")).toHaveLength(0);
    expect(findByTestId(tree, "inquiry-alternative")).toHaveLength(2);
    expect(
      findByTestId(tree, "inquiry-alternative-text").map((node) => node.props.children)
    ).toEqual(["Primera línea\nSegunda línea", "<b>No es HTML</b>\nSigue igual."]);
    expect(visibleText(section)).not.toContain("Ver diferencias");
  });

  it("draws real del and ins with the screen-reader text around each change", () => {
    const original = render({
      alternatives: {
        title: "Otras",
        options: [{ intent: "Cambia el final.", text: "texto nuevo" }],
      },
      isOpen: () => true,
      baseOf: () => "original",
    });
    const del = findElements(original, (element) => element.type === "del");
    const ins = findElements(original, (element) => element.type === "ins");
    expect(del).toHaveLength(1);
    expect(ins).toHaveLength(1);
    expect(elementText(del[0])).toBe("[se quita: original]");
    expect(elementText(ins[0])).toBe("[se añade: nuevo]");

    const initial = render({
      alternatives: {
        title: "Otras",
        options: [{ intent: "Cambia el final.", text: "texto nuevo" }],
      },
      isOpen: () => true,
      baseOf: () => "initial",
    });
    expect(elementText(findElements(initial, (element) => element.type === "del")[0])).toBe(
      "[se quita: sugerido]"
    );
    expect(elementText(findElements(initial, (element) => element.type === "ins")[0])).toBe(
      "[se añade: nuevo]"
    );
    expect(
      findElements(
        getByTestId(initial, "inquiry-difference-text"),
        (element) => element.type === React.Fragment && element.props.children === "texto "
      )
    ).toHaveLength(1);
  });

  it("never draws Usar esta alternativa or a sentence about opening it in the card", () => {
    const tree = render();
    const text = textOfVisible(tree);
    expect(text).not.toContain("Usar esta alternativa");
    expect(text).not.toContain("Abrir");
    expect(text).not.toContain("tarjeta");
  });

  it("toggles the control and picks each base through button callbacks", () => {
    const onToggle = vi.fn();
    const onSelectBase = vi.fn();
    const tree = render({ isOpen: () => true, onToggle, onSelectBase });
    const toggle = findByTestId(tree, "inquiry-differences-toggle")[1];
    toggle.props.onClick();
    expect(onToggle).toHaveBeenCalledWith(1);

    findByTestId(tree, "inquiry-base-original")[0].props.onClick();
    expect(onSelectBase).toHaveBeenCalledWith(0, "original");
    findByTestId(tree, "inquiry-base-initial")[0].props.onClick();
    expect(onSelectBase).toHaveBeenCalledWith(0, "initial");
  });
});

/** Text of one element without the hidden screen-reader spans. */
function elementText(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(elementText).join("");
  }
  if (React.isValidElement<Record<string, unknown>>(value)) {
    return elementText(value.props.children);
  }
  return "";
}

/** Text of the whole tree without the hidden screen-reader spans. */
function textOfVisible(tree: unknown): string {
  return visibleText(tree);
}

describe("InquiryAlternatives use action", () => {
  const onUse = vi.fn();

  it("draws Usar esta alternativa between the option text and Ver diferencias, described by its intent, and the sentence below the list", () => {
    const tree = render({ onUse }) as AnyElement;
    const options = findByTestId(tree, "inquiry-alternative");
    const first = options[0];
    const intent = getByTestId(first, "inquiry-alternative-intent");
    const text = getByTestId(first, "inquiry-alternative-text");
    const use = getByTestId(first, "inquiry-use-alternative");
    const toggle = getByTestId(first, "inquiry-differences-toggle");

    expect(use.type).toBe("button");
    expect(use.props.type).toBe("button");
    expect(use.props.children).toBe("Usar esta alternativa");
    expect(use.props["aria-describedby"]).toBe(intent.props.id);
    expect(visibleText(text)).toBe("Primera línea\nSegunda línea");
    expect(use.props.className).toContain("use");
    expect(visibleText(tree)).toContain(
      "Se abre en la tarjeta para que la revises. El documento no cambia hasta que aceptes."
    );

    const order = findElements(tree, () => true);
    const indexOf = (element: AnyElement) => order.indexOf(element);
    expect(indexOf(text)).toBeLessThan(indexOf(use));
    expect(indexOf(use)).toBeLessThan(indexOf(toggle));

    use.props.onClick();
    expect(onUse).toHaveBeenCalledWith("Primera línea\nSegunda línea");
  });

  it("does not draw the use action or sentence without a handler or for a comment-only card", () => {
    expect(textOfVisible(render())).not.toContain("Usar esta alternativa");
    expect(textOfVisible(render())).not.toContain("Se abre en la tarjeta");
    const comment = render({ card: { ...CARD, type: "comment-only" }, onUse }) as AnyElement;
    expect(findByTestId(comment, "inquiry-use-alternative")).toHaveLength(0);
    expect(textOfVisible(comment)).not.toContain("Se abre en la tarjeta");
  });
});
