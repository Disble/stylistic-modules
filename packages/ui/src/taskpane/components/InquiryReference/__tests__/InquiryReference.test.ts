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
  severity: "high",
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
  it("opens with the title, the pill and severity of the card, and its original, proposal and justification", () => {
    const html = markup(CARD);

    expect(html).toContain("Sobre esta tarjeta");
    expect(html).toContain('data-testid="card-category-pill"');
    expect(html).toContain("Estilo");
    expect(html).toContain('data-testid="card-severity-indicator"');
    expect(html).toContain("Severidad alta");
    expect(html).not.toContain("<dt");
    expect(html).not.toContain("Original: ");
    expect(html).not.toContain("Propuesta: ");
    expect(html).not.toContain("srOnly");
    expect(html.indexOf(">Original<")).toBeGreaterThan(-1);
    expect(html.indexOf(">Original<")).toBeLessThan(html.indexOf(">azul<"));
    expect(html.indexOf(">Propuesta<")).toBeGreaterThan(-1);
    expect(html.indexOf(">Propuesta<")).toBeLessThan(html.indexOf(">celeste<"));
    expect(html).toContain("Es más preciso.");
  });

  it("shows only the category pill when the captured card carries no severity", () => {
    const html = markup({ ...CARD, severity: undefined });

    expect(html).toContain('data-testid="card-category-pill"');
    expect(html).toContain("Estilo");
    expect(html).not.toContain('data-testid="card-severity-indicator"');
    expect(html).not.toContain("Severidad");
  });

  it("prefers the text the host located and says when the proposal deletes it", () => {
    const html = markup({ ...CARD, original: "Azul", suggestedText: "" });

    expect(html).toContain("Azul");
    expect(html).not.toContain(">azul<");
    expect(html).toContain(">Propuesta<");
    expect(html).not.toContain("Propuesta: ");
    expect(html).toContain("Eliminar este texto");
  });

  it("shows a comment beside its text, without a proposal", () => {
    const html = markup({ ...CARD, type: "comment-only", suggestedText: undefined });

    expect(html).toContain("Comentario");
    expect(html).toContain("Es más preciso.");
    expect(html).toContain(">Original<");
    expect(html).not.toContain(">Propuesta<");
    expect(html).not.toContain("Eliminar este texto");
  });

  it("folds to one small line each, without a visible title or the justification, and names the part for assistive technology", () => {
    const html = markup(CARD, false);

    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("Sobre esta tarjeta");
    expect(html).toContain("Original: ");
    expect(html).toContain("Propuesta: ");
    expect(html.indexOf("Sobre esta tarjeta")).toBeLessThan(html.indexOf("azul"));
    expect(html.indexOf("Original: ")).toBeLessThan(html.indexOf("azul"));
    expect(html.indexOf("Propuesta: ")).toBeLessThan(html.indexOf("celeste"));
    expect(html).not.toContain('class="title"');
    expect(html).not.toContain("Es más preciso.");
    expect(html).not.toContain('data-testid="card-category-pill"');
    expect(markup(CARD)).toContain('aria-expanded="true"');
  });

  it("keeps a comment without a proposal when folded, and still names it", () => {
    const html = markup({ ...CARD, type: "comment-only", suggestedText: undefined }, false);

    expect(html).toContain("Sobre esta tarjeta");
    expect(html).toContain("Original: ");
    expect(html).toContain("azul");
    expect(html).not.toContain("Propuesta");
  });

  it("keeps the deletion meaning when folded", () => {
    const html = markup({ ...CARD, suggestedText: "" }, false);

    expect(html).toContain("Propuesta: ");
    expect(html).toContain("Eliminar este texto");
  });

  it("points aria-controls to the detail only while it is rendered", () => {
    const openHtml = markup(CARD, true);
    expect(openHtml).toContain('aria-expanded="true"');
    expect(openHtml).toContain('aria-controls="inquiry-detail"');
    expect(openHtml).toContain('id="inquiry-detail"');

    const foldedHtml = markup(CARD, false);
    expect(foldedHtml).toContain('aria-expanded="false"');
    expect(foldedHtml).not.toContain("aria-controls");
    expect(foldedHtml).not.toContain('id="inquiry-detail"');
  });

  it("asks to fold or unfold from the whole header row", () => {
    const onToggle = vi.fn();
    const tree = InquiryReference({ card: CARD, isOpen: true, onToggle }) as AnyElement;
    const [toggle] = findElements(
      tree,
      (element) => element.props["aria-expanded"] === true && element.props.onClick === onToggle
    );

    toggle.props.onClick();

    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(toggle.props["aria-controls"]).toBe("inquiry-detail");
  });
});
