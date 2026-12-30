import type { AskInquiry } from "@stylistic/core";
import * as React from "react";
import { CheckmarkRegular, ChevronRightRegular } from "@fluentui/react-icons";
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
import { ask, open, render, SOURCED_REPLY, textOf } from "./InquiryPanelTestHelper";

describe("InquiryPanel source selection and paragraphs", () => {
  beforeEach(() => {
    resetResultsPanelState();
  });

  afterEach(() => {
    resetResultsPanelState();
  });

  it("puts a green check, the summary text and the turning chevron after it", async () => {
    await open(vi.fn<AskInquiry>().mockResolvedValue(SOURCED_REPLY));
    await ask("¿Por qué?");
    const panel = render();
    const toggle = getByTestId(panel.current, "inquiry-activity-toggle");
    const children = React.Children.toArray(toggle.props.children).filter(
      React.isValidElement
    ) as AnyElement[];

    expect(children[0].type).toBe(CheckmarkRegular);
    expect(textOf(children[1])).toBe("Consultó 2 fuentes · 0,0 s");
    expect(children[2].type).toBe(ChevronRightRegular);
    expect(children[2].props.className).not.toContain("chevronOpen");

    toggle.props.onClick();
    const opened = getByTestId(panel.current, "inquiry-activity-toggle");
    const openedChildren = React.Children.toArray(opened.props.children).filter(
      React.isValidElement
    ) as AnyElement[];
    expect(openedChildren[2].props.className).toContain("chevronOpen");
  });

  it("marks only the passage and citation that were clicked when a source repeats", async () => {
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({
        ...SOURCED_REPLY,
        answer: "Razón [1] y otra vez [1].",
      })
    );
    await ask("¿Por qué?");
    const panel = render();
    const before = findByTestId(panel.current, "inquiry-claim");
    const citations = findByTestId(panel.current, "inquiry-citation");
    const firstRef = (citations[0] as unknown as { ref?: (element: unknown) => void }).ref;
    const secondRef = (citations[1] as unknown as { ref?: (element: unknown) => void }).ref;
    const firstElement = { focus: vi.fn() };
    const secondElement = { focus: vi.fn() };
    firstRef?.(firstElement);
    secondRef?.(secondElement);
    firstRef?.(null);

    citations[1].props.onClick();
    const after = findByTestId(panel.current, "inquiry-claim");
    const openedCitations = findByTestId(panel.current, "inquiry-citation");

    expect(after[0].props.className).toBe(before[0].props.className);
    expect(after[1].props.className).not.toBe(before[1].props.className);
    expect(openedCitations[0].props["aria-current"]).toBeUndefined();
    expect(openedCitations[1].props["aria-current"]).toBe("true");
  });

  it("gives 20px line height only to paragraphs without citations", async () => {
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({
        ...SOURCED_REPLY,
        answer: "Con cita [1].\nSin cita.",
        sources: [SOURCED_REPLY.sources[0]],
      })
    );
    await ask("¿Por qué?");
    const paragraphs = findByTestId(render().current, "inquiry-cited");

    expect(textOf(paragraphs[0])).toBe("Con cita[1].");
    expect(paragraphs[0].props.className).not.toContain("citedPlain");
    expect(textOf(paragraphs[1])).toBe("Sin cita.");
    expect(paragraphs[1].props.className).toContain("citedPlain");
  });
  it("returns from a source opened without a citation", async () => {
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({
        ...SOURCED_REPLY,
        answer: "Razón [1].",
        sources: [SOURCED_REPLY.sources[0]],
      })
    );
    await ask("¿Por qué?");
    const panel = render();
    const [citation] = findByTestId(panel.current, "inquiry-citation");
    const citationFocus = { focus: vi.fn() };
    (citation as unknown as { ref?: (element: unknown) => void }).ref?.(citationFocus);
    getByTestId(panel.current, "inquiry-sources-toggle").props.onClick();
    const [source] = findByTestId(panel.current, "inquiry-source");
    const [returnButton] = findElements(
      source,
      (element) => element.props["data-testid"] === "inquiry-source-return"
    );
    returnButton.props.onClick();
    expect(citationFocus.focus).toHaveBeenCalledTimes(1);
  });
});
