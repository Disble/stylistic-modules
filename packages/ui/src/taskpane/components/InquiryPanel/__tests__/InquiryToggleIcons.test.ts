import { ChevronUpRegular } from "@fluentui/react-icons";
import { describe, expect, it, vi } from "vitest";
import { findElements } from "../../../__tests__/ElementTreeTestHelper";
import { InquiryReference } from "../../InquiryReference";
import { InquirySources } from "../../InquirySources";

vi.mock("@fluentui/react-components", () => ({
  makeStyles: () => () =>
    new Proxy({}, { get: (_target, key) => (typeof key === "string" ? key : "") }),
  mergeClasses: (...classes: unknown[]) =>
    classes
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" "),
  tokens: new Proxy({}, { get: () => "" }),
}));

/** One captured card for the reference toggle. */
const CARD = {
  id: "c",
  type: "track-change" as const,
  category: "Estilo",
  severity: "high" as const,
  context: "El barco azul.",
  anchor: "azul",
  suggestedText: "celeste",
  justification: "Es más preciso.",
};

/** One synthetic source for the sources toggle. */
const SOURCE = {
  number: 1,
  title: "Manual sintético",
  url: "https://example.org/1",
  kind: "specialist" as const,
};

/** Returns the toggle icon classes and confirms its base icon points up. */
function toggleIconClasses(element: unknown): string {
  const [icon] = findElements(element, (candidate) => candidate.type === ChevronUpRegular);
  expect(icon).toBeDefined();
  return String(icon?.props.className ?? "");
}

describe("inquiry toggle icons", () => {
  it("points the reference chevron down when closed and up when open", () => {
    const closed = InquiryReference({ card: CARD, isOpen: false, onToggle: () => undefined });
    const open = InquiryReference({ card: CARD, isOpen: true, onToggle: () => undefined });

    expect(toggleIconClasses(closed)).toBe("toggleIcon toggleIconClosed");
    expect(toggleIconClasses(open)).toBe("toggleIcon");
  });

  it("points the sources chevron down when closed and up when open", () => {
    const props = {
      turnId: 1,
      sources: [SOURCE],
      selected: undefined,
      selectionFocus: undefined,
      onToggle: () => undefined,
      onOpenOriginal: () => undefined,
      onReturnToPassage: () => undefined,
    };
    const closed = InquirySources({ ...props, isOpen: false });
    const open = InquirySources({ ...props, isOpen: true });

    expect(toggleIconClasses(closed)).toBe("toggleIcon toggleIconClosed");
    expect(toggleIconClasses(open)).toBe("toggleIcon");
  });
});
