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

describe("InquiryPanel replies without steps", () => {
  beforeEach(() => {
    resetResultsPanelState();
  });

  afterEach(() => {
    resetResultsPanelState();
  });

  it("draws the answer of an older hub without any activity line or 0,0 s summary", async () => {
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({ threadId: "t", answer: "Respuesta directa." })
    );
    await ask("¿Por qué?");
    const tree = render().current;

    expect(findByTestId(tree, "inquiry-activity")).toHaveLength(0);
    expect(findByTestId(tree, "inquiry-activity-toggle")).toHaveLength(0);
    expect(findByTestId(tree, "inquiry-activity-line")).toHaveLength(0);
    expect(findByTestId(tree, "inquiry-cited").map(textOf)).toEqual(["Respuesta directa."]);
    expect(textOf(getByTestId(tree, "inquiry-answer"))).toBe("Respuesta directa.");
    expect(textOf(tree)).not.toContain("0,0 s");
  });

  it("keeps the answer and sources when there are no steps or activity", async () => {
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({
        threadId: "t",
        answer: "Respuesta [1].",
        sources: [SOURCED_REPLY.sources[0]],
      })
    );
    await ask("¿Por qué?");
    const tree = render().current;

    expect(findByTestId(tree, "inquiry-activity")).toHaveLength(0);
    expect(findByTestId(tree, "inquiry-cited").map(textOf)).toEqual(["Respuesta[1]."]);
    expect(findByTestId(tree, "inquiry-sources-toggle")).toHaveLength(1);
    expect(textOf(tree)).not.toContain("0,0 s");
  });
});
