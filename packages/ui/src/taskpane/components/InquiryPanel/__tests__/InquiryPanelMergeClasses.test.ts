import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ChevronUpRegular } from "@fluentui/react-icons";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InquiryActivity } from "../../InquiryActivity";
import { InquiryAnswer } from "../../InquiryAnswer";
import { InquiryReference } from "../../InquiryReference";
import { InquirySources } from "../../InquirySources";

/** One captured card for the rendered inquiries. */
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

/** One synthetic source with a date and excerpt. */
const SOURCE = {
  number: 1,
  title: "Manual sintético",
  url: "https://example.org/1",
  kind: "specialist" as const,
  consultedAt: "10/03/2026",
  excerpt: "Texto literal de la fuente.",
};

/** The data really sent with the card. */
const SENT = { card: CARD, surrounding: { before: "Antes.", after: "Después." } };

/** Captures the console output of a render and returns any mergeClasses complaints. */
function mergeClassMessages(render: () => string): string[] {
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  try {
    render();
    return [...error.mock.calls, ...warn.mock.calls]
      .map((args) => args.map(String).join(" "))
      .filter((message) => message.includes("mergeClasses()"));
  } finally {
    error.mockRestore();
    warn.mockRestore();
  }
}

describe("inquiry classes merged through mergeClasses", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("emits no mergeClasses complaint for combined activity, citation, reference and source classes", () => {
    const messages = mergeClassMessages(() => {
      const steps = [
        { kind: "search_rae" as const, state: "ok" as const, durationMs: 1400, query: "palabra" },
      ];
      const running = [
        {
          kind: "search_rae" as const,
          state: "running" as const,
          durationMs: 200,
          query: "palabra",
        },
      ];
      return [
        renderToStaticMarkup(
          React.createElement(InquiryActivity, {
            sent: SENT,
            steps,
            summary: "Consultó 1 fuente · 1,4 s",
            isOpen: true,
            openDetail: () => true,
            onToggle: () => undefined,
            onToggleDetail: () => undefined,
          })
        ),
        renderToStaticMarkup(
          React.createElement(InquiryActivity, {
            sent: SENT,
            steps: running,
            summary: "",
            isOpen: false,
            openDetail: () => false,
            onToggle: () => undefined,
            onToggleDetail: () => undefined,
            pending: { stepsAt: 1000, startedAt: 1000, now: 1500 },
          })
        ),
        renderToStaticMarkup(
          React.createElement(InquiryAnswer, {
            answer: "Razón [1] y [1].",
            sources: [SOURCE],
            selectedCitationKey: "citation-1-https://example.org/1-1",
            onOpenCitation: () => undefined,
            onCitationRef: () => undefined,
          })
        ),
        renderToStaticMarkup(
          React.createElement(InquiryReference, {
            card: CARD,
            isOpen: false,
            onToggle: () => undefined,
          })
        ),
        renderToStaticMarkup(
          React.createElement(InquiryReference, {
            card: CARD,
            isOpen: true,
            onToggle: () => undefined,
          })
        ),
        renderToStaticMarkup(
          React.createElement(InquirySources, {
            turnId: 1,
            sources: [SOURCE],
            isOpen: true,
            selected: 1,
            selectionFocus: 1,
            onToggle: () => undefined,
            onOpenOriginal: () => undefined,
            onReturnToPassage: () => undefined,
          })
        ),
      ].join("");
    });

    expect(messages).toEqual([]);
  });

  it("draws the reference and sources toggles with the up chevron as their base icon", () => {
    const chevronPath = /d="([^"]+)"/.exec(
      renderToStaticMarkup(React.createElement(ChevronUpRegular))
    )?.[1];
    const reference = renderToStaticMarkup(
      React.createElement(InquiryReference, { card: CARD, isOpen: true, onToggle: () => undefined })
    );
    const sources = renderToStaticMarkup(
      React.createElement(InquirySources, {
        turnId: 1,
        sources: [SOURCE],
        isOpen: true,
        selected: undefined,
        selectionFocus: undefined,
        onToggle: () => undefined,
        onOpenOriginal: () => undefined,
        onReturnToPassage: () => undefined,
      })
    );

    expect(chevronPath).toBeDefined();
    expect(reference).toContain(chevronPath);
    expect(sources).toContain(chevronPath);
  });
});
