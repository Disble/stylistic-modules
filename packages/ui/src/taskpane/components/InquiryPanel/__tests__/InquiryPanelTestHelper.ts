import type { AskInquiry } from "@stylistic/core";
import * as React from "react";
import { vi } from "vitest";
import {
  findByTestId,
  findElements,
  getByTestId,
  type AnyElement,
} from "../../../__tests__/ElementTreeTestHelper";
import { flushPromises, renderHook } from "../../../__tests__/HookRuntimeTestHelper";
import { openResultsPanelInquiry, restoreResultsPanel } from "../../../ResultsPanelStore";
import type { ResultsPanelDeps } from "../../../SuggestionCardRenderer";
import { InquiryActivity } from "../../InquiryActivity";
import { InquiryAttempt } from "../../InquiryAttempt";
import { InquiryAlternatives } from "../../InquiryAlternatives";
import { InquiryAnswer } from "../../InquiryAnswer";
import { InquiryComposer } from "../../InquiryComposer";
import { InquirySources } from "../../InquirySources";
import { InquiryTurn } from "../../InquiryTurn";
import { InquiryReference } from "../../InquiryReference";
import { InquiryPanel } from "../InquiryPanel";

/** A synthetic reply with citations, activity and a web suggestion. */
export const SOURCED_REPLY = {
  threadId: "t",
  answer: "Razón [1] y [2].",
  sources: [
    {
      number: 1,
      title: "Manual sintético",
      url: "https://example.org/1",
      kind: "specialist" as const,
    },
    {
      number: 2,
      title: "Página sintética",
      url: "http://example.org/2",
      kind: "web" as const,
      consultedAt: "10/03/2026",
    },
  ],
  activity: [
    { tool: "search_rae", query: "palabra", outcome: "ok" as const, durationMs: 10 },
    { tool: "search_web", query: "dato", outcome: "error" as const, durationMs: 20 },
  ],
  webSuggested: true,
};

/** Collects the visible text of a rendered element tree. */
export function textOf(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(textOf).join("");
  }
  if (React.isValidElement<Record<string, unknown>>(value)) {
    return textOf(value.props.children);
  }
  return "";
}

/** Creates a promise with externally controlled resolution. */
export function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Shows a review with one pending card and opens its inquiry over the given transport. */
export async function open(
  inquire: AskInquiry,
  canInquire: () => Promise<boolean> = () => Promise.resolve(true),
  openExternal?: (url: string) => void,
  extra: Record<string, unknown> = {},
  depsExtra: Partial<ResultsPanelDeps> = {}
): Promise<void> {
  const inquiries = { canInquire, inquire, ...(openExternal ? { openExternal } : {}), ...extra };
  restoreResultsPanel(
    [
      {
        analysisId: "analysis-1",
        recordedAt: "2026-12-09T10:00:00.000Z",
        isSelection: false,
        suggestion: {
          id: "a",
          context: "Contexto con texto original.",
          anchor: "texto original",
          suggestedText: "texto sugerido",
          justification: "Mas claro",
          category: "Claridad",
          severity: "medium",
          type: "track-change",
        },
        review: { kind: "pending" },
      },
    ],
    { inquiries, ...depsExtra } as unknown as ResultsPanelDeps
  );
  await flushPromises();
  openResultsPanelInquiry("a");
}

/** Expands the conversation components into their markup so tests can inspect them without a DOM. */
function expandComponent(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(expandComponent);
  }
  if (!React.isValidElement<Record<string, unknown>>(value)) {
    return value;
  }
  if (value.type === InquiryTurn) {
    return expandComponent(InquiryTurn(value.props as React.ComponentProps<typeof InquiryTurn>));
  }
  if (value.type === InquiryAttempt) {
    return expandComponent(
      InquiryAttempt(value.props as React.ComponentProps<typeof InquiryAttempt>)
    );
  }
  if (value.type === InquiryAnswer) {
    return expandComponent(
      InquiryAnswer(value.props as React.ComponentProps<typeof InquiryAnswer>)
    );
  }
  if (value.type === InquiryActivity) {
    return expandComponent(
      InquiryActivity(value.props as React.ComponentProps<typeof InquiryActivity>)
    );
  }
  if (value.type === InquiryAlternatives) {
    return expandComponent(
      InquiryAlternatives(value.props as React.ComponentProps<typeof InquiryAlternatives>)
    );
  }
  if (value.type === InquirySources) {
    return expandComponent(
      InquirySources(value.props as React.ComponentProps<typeof InquirySources>)
    );
  }
  if (value.type === InquiryComposer) {
    return expandComponent(
      InquiryComposer(value.props as React.ComponentProps<typeof InquiryComposer>)
    );
  }
  const { children } = value.props;
  if (children === undefined) {
    return value;
  }
  return React.cloneElement(value, { ...value.props, children: expandComponent(children) });
}

/** Unmounts the previous rendered panel so its effects stop before a new render. */
let unmountPrevious: (() => void) | undefined;

/** Renders the panel as the store is now, with its conversation components expanded. */
export function render() {
  unmountPrevious?.();
  const rendered = renderHook(() => InquiryPanel() as AnyElement);
  unmountPrevious = rendered.unmount;
  return {
    get current(): AnyElement {
      return expandComponent(rendered.result.current) as AnyElement;
    },
  };
}

/** The reference to the card inside a rendered panel. */
export function referenceOf(tree: AnyElement): AnyElement {
  const [reference] = findElements(tree, (element) => element.type === InquiryReference);
  return reference;
}

/** Writes a question in the panel. */
export function write(question: string): void {
  getByTestId(render().current, "inquiry-question").props.onChange({
    target: { value: question },
  });
}

/** Presses a key in the question field and says whether the browser's own action was stopped. */
export function press(key: string, shiftKey = false): boolean {
  const preventDefault = vi.fn();
  getByTestId(render().current, "inquiry-question").props.onKeyDown({
    key,
    shiftKey,
    preventDefault,
  });
  return preventDefault.mock.calls.length > 0;
}

/** Writes a question, sends it with Enter and waits for the hub's answer. */
export async function ask(question: string): Promise<void> {
  write(question);
  press("Enter");
  await flushPromises();
}

/** The text of every part with the given test id. */
export function textsOf(testId: string): unknown[] {
  return findByTestId(render().current, testId).map((element) => element.props.children);
}
