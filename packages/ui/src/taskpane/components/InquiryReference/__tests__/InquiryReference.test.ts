import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import "../../../__tests__/TaskpaneFluentMocks";
import { findElements, type AnyElement } from "../../../__tests__/ElementTreeTestHelper";
import { InquiryReference } from "../InquiryReference";
import type { InquiryReferenceProps } from "../InquiryReference.types";

/** An invented change, as the inquiry captured it. */
const CARD: InquiryReferenceProps["card"] = {
  id: "a",
  type: "track-change",
  category: "Estilo",
  context: "El barco azul.",
  anchor: "azul",
  suggestedText: "celeste",
  justification: "Es más preciso.",
};

/** Renders the reference of a card to static markup. */
function markup(card: InquiryReferenceProps["card"], isOpen = true): string {
  return renderToStaticMarkup(
    React.createElement(InquiryReference, { card, isOpen, onToggle: vi.fn() })
  );
}

describe("InquiryReference", () => {
  it("shows the original, the proposal and the explanation of a change", () => {
    const html = markup(CARD);

    for (const text of [
      "Original",
      "azul",
      "Propuesta",
      "celeste",
      "Explicación",
      "Es más preciso.",
    ]) {
      expect(html).toContain(text);
    }
  });

  it("prefers the text the host located and says when the proposal deletes it", () => {
    const html = markup({ ...CARD, original: "Azul", suggestedText: "" });

    expect(html).toContain("Azul");
    expect(html).not.toContain("azul");
    expect(html).toContain("Eliminar este texto");
  });

  it("shows a comment beside its text, without a proposal", () => {
    const html = markup({ ...CARD, type: "comment-only", suggestedText: undefined });

    expect(html).toContain("Comentario");
    expect(html).toContain("Es más preciso.");
    expect(html).not.toContain("Propuesta");
  });

  it("folds to the two texts, without the explanation, and says so to assistive technology", () => {
    const html = markup(CARD, false);

    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("azul");
    expect(html).toContain("celeste");
    expect(html).not.toContain("Es más preciso.");
    expect(markup(CARD)).toContain('aria-expanded="true"');
  });

  it("asks to fold or unfold from its title", () => {
    const onToggle = vi.fn();
    const tree = InquiryReference({ card: CARD, isOpen: true, onToggle }) as AnyElement;
    const [title] = findElements(
      tree,
      (element) => element.props.children === "Sobre esta tarjeta"
    );

    title.props.onClick();

    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
