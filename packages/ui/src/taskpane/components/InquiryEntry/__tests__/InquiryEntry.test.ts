import { describe, expect, it, vi } from "vitest";
import "../../../__tests__/TaskpaneFluentMocks";
import { findElements, type AnyElement } from "../../../__tests__/ElementTreeTestHelper";
import { InquiryEntry } from "../InquiryEntry";

/** Renders the entry of card "s1" and returns its button with the spies. */
function render(returningCardId?: string) {
  const actions = { onOpen: vi.fn(), onReturned: vi.fn() };
  const tree = InquiryEntry({ cardId: "s1", returningCardId, ...actions });
  const [button] = findElements(tree, (element) => element.props["data-action"] === "inquire");
  return { ...actions, button: button as AnyElement & { ref: unknown } };
}

describe("InquiryEntry", () => {
  it("opens the inquiry of its card from a named button", () => {
    const { button, onOpen } = render();

    button.props.onClick();

    expect(button.props).toMatchObject({
      "aria-label": "Consultar sugerencia",
      children: "Consultar",
      type: "button",
    });
    expect(onOpen).toHaveBeenCalledWith("s1");
  });

  it("takes the focus back once when the author returns from its inquiry", () => {
    const { button, onReturned } = render("s1");
    const element = { focus: vi.fn() };
    const attach = button.ref as (element: unknown) => void;

    attach(element);
    attach(null);

    expect(element.focus).toHaveBeenCalledTimes(1);
    expect(onReturned).toHaveBeenCalledTimes(1);
  });

  it("leaves the focus alone otherwise, as when the entry appears late", () => {
    expect(render().button.ref).toBeNull();
    expect(render("s2").button.ref).toBeNull();
  });
});
