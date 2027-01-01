import type { AskInquiry } from "@stylistic/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findByTestId, getByTestId } from "../../../__tests__/ElementTreeTestHelper";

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

/** Attaches focus spies to the rendered citation buttons. */
function citationRefs(tree: unknown): Array<{ focus: ReturnType<typeof vi.fn> }> {
  const citations = findByTestId(tree, "inquiry-citation");
  const elements = citations.map(() => ({ focus: vi.fn() }));
  citations.forEach((citation, index) => {
    (citation as unknown as { ref?: (element: unknown) => void }).ref?.(elements[index]);
  });
  return elements;
}

describe("InquiryPanel citation groups", () => {
  beforeEach(() => {
    resetResultsPanelState();
  });

  afterEach(() => {
    resetResultsPanelState();
  });

  it("marks the shared passage and only the chosen citation of a group, and returns to that citation", async () => {
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({
        ...SOURCED_REPLY,
        answer: "Texto común [1][2]",
        webSuggested: false,
      })
    );
    await ask("¿Por qué?");
    const panel = render();
    const refs = citationRefs(panel.current);

    findByTestId(panel.current, "inquiry-citation")[1].props.onClick();
    const claims = findByTestId(panel.current, "inquiry-claim");
    const citations = findByTestId(panel.current, "inquiry-citation");

    expect(claims).toHaveLength(1);
    expect(textOf(claims[0])).toBe("Texto común[1][2]");
    expect(claims[0].props.className).toContain("claimSelected");
    expect(citations[0].props["aria-current"]).toBeUndefined();
    expect(citations[1].props["aria-current"]).toBe("true");

    const sources = findByTestId(panel.current, "inquiry-source");
    const returnButton = getByTestId(sources[1], "inquiry-source-return");
    returnButton.props.onClick();
    expect(refs[1].focus).toHaveBeenCalledTimes(1);
    expect(refs[0].focus).not.toHaveBeenCalled();
  });

  it("switches the chosen citation inside the group without blank passages", async () => {
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({
        ...SOURCED_REPLY,
        answer: "Texto común [1][2]",
        webSuggested: false,
      })
    );
    await ask("¿Por qué?");
    const panel = render();
    const refs = citationRefs(panel.current);

    findByTestId(panel.current, "inquiry-citation")[0].props.onClick();
    const claims = findByTestId(panel.current, "inquiry-claim");
    const citations = findByTestId(panel.current, "inquiry-citation");

    expect(claims).toHaveLength(1);
    expect(claims.every((claim) => textOf(claim).trim().length > 0)).toBe(true);
    expect(claims[0].props.className).toContain("claimSelected");
    expect(textOf(claims[0])).toBe("Texto común[1][2]");
    expect(citations[0].props["aria-current"]).toBe("true");
    expect(citations[1].props["aria-current"]).toBeUndefined();

    const sources = findByTestId(panel.current, "inquiry-source");
    const returnButton = getByTestId(sources[0], "inquiry-source-return");
    returnButton.props.onClick();
    expect(refs[0].focus).toHaveBeenCalledTimes(1);
    expect(refs[1].focus).not.toHaveBeenCalled();
  });

  it("marks no empty passage when the paragraph starts with the citation and keeps its text", async () => {
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({
        ...SOURCED_REPLY,
        answer: "[1] Texto después",
        sources: [SOURCED_REPLY.sources[0]],
        webSuggested: false,
      })
    );
    await ask("¿Por qué?");
    const panel = render();

    findByTestId(panel.current, "inquiry-citation")[0].props.onClick();
    const claims = findByTestId(panel.current, "inquiry-claim");
    const paragraph = getByTestId(panel.current, "inquiry-cited");

    expect(textOf(paragraph)).toBe("[1] Texto después");
    expect(claims.every((claim) => textOf(claim).trim().length > 0)).toBe(true);
    expect(
      claims.filter((claim) => String(claim.props.className).includes("claimSelected"))
    ).toHaveLength(0);
    expect(findByTestId(panel.current, "inquiry-citation")[0].props["aria-current"]).toBe("true");
  });
});
