import type { AskInquiry, InquiryAvailability, InquiryReply } from "@stylistic/core";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getByTestId, type AnyElement } from "../../../__tests__/ElementTreeTestHelper";
import { renderHook } from "../../../__tests__/HookRuntimeTestHelper";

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

import {
  editResultsPanelInquiry,
  refreshResultsPanelInquiries,
  resetResultsPanelState,
  sendResultsPanelInquiry,
} from "../../../ResultsPanelStore";
import { InquiryActivity } from "../../InquiryActivity";
import { InquiryAttempt } from "../../InquiryAttempt";
import { InquiryAnswer } from "../../InquiryAnswer";
import { InquiryComposer } from "../../InquiryComposer";
import { InquirySources } from "../../InquirySources";
import { InquiryTurn } from "../../InquiryTurn";
import { InquiryPanel } from "../InquiryPanel";
import { deferred, open, textOf } from "./InquiryPanelTestHelper";

/** Expands the conversation components so tests can inspect their element trees without a DOM. */
function expand(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(expand);
  }
  if (!React.isValidElement<Record<string, unknown>>(value)) {
    return value;
  }
  if (value.type === InquiryTurn) {
    return expand(InquiryTurn(value.props as React.ComponentProps<typeof InquiryTurn>));
  }
  if (value.type === InquiryAttempt) {
    return expand(InquiryAttempt(value.props as React.ComponentProps<typeof InquiryAttempt>));
  }
  if (value.type === InquiryAnswer) {
    return expand(InquiryAnswer(value.props as React.ComponentProps<typeof InquiryAnswer>));
  }
  if (value.type === InquiryActivity) {
    return expand(InquiryActivity(value.props as React.ComponentProps<typeof InquiryActivity>));
  }
  if (value.type === InquirySources) {
    return expand(InquirySources(value.props as React.ComponentProps<typeof InquirySources>));
  }
  if (value.type === InquiryComposer) {
    return expand(InquiryComposer(value.props as React.ComponentProps<typeof InquiryComposer>));
  }
  const { children } = value.props;
  if (children === undefined) {
    return value;
  }
  return React.cloneElement(value, { ...value.props, children: expand(children) });
}

/** Mounts the panel once so its effects persist across store changes. */
function mountPanel() {
  const rendered = renderHook(() => InquiryPanel() as AnyElement);
  return {
    get current(): AnyElement {
      return expand(rendered.result.current) as AnyElement;
    },
    unmount: rendered.unmount,
  };
}

/** A minimal event target for window and document listeners in the node test environment. */
function eventTarget() {
  const listeners: Record<string, Set<() => void>> = {};
  return {
    addEventListener(type: string, listener: () => void): void {
      (listeners[type] ??= new Set()).add(listener);
    },
    removeEventListener(type: string, listener: () => void): void {
      listeners[type]?.delete(listener);
    },
    dispatch(type: string): void {
      for (const listener of listeners[type] ?? []) {
        listener();
      }
    },
  };
}

/** A fake browser window and document with a visible page. */
function browserGlobals() {
  const windowTarget = eventTarget();
  const documentTarget = eventTarget();
  const document = {
    ...documentTarget,
    activeElement: undefined,
    body: {},
    documentElement: {},
    hidden: false,
    visibilityState: "visible",
  };
  vi.stubGlobal("window", windowTarget);
  vi.stubGlobal("document", document);
  return { windowTarget, document, documentTarget };
}

/** Sends a question while the hub has not answered it yet. */
function sendPending(): void {
  editResultsPanelInquiry("¿Por qué?");
  void sendResultsPanelInquiry();
}

/** The panel mounted by the current test, so it can be torn down between cases. */
let mounted: { unmount: () => void } | undefined;

describe("InquiryPanel live running time", () => {
  beforeEach(() => {
    resetResultsPanelState();
  });

  afterEach(() => {
    mounted?.unmount();
    mounted = undefined;
    resetResultsPanelState();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("stops the timer on pagehide and restarts it with the right time on pageshow", async () => {
    const late = deferred<InquiryReply>();
    const inquire = vi.fn<AskInquiry>().mockReturnValue(late.promise);
    await open(inquire);
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "Date"] });
    vi.setSystemTime(100_000);
    const { windowTarget } = browserGlobals();
    sendPending();
    const panel = mountPanel();
    mounted = panel;

    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(300);
    expect(textOf(getByTestId(panel.current, "inquiry-live-step"))).toContain("0,3 s");

    windowTarget.dispatch("pagehide");
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(700);
    expect(textOf(getByTestId(panel.current, "inquiry-live-step"))).toContain("0,3 s");

    windowTarget.dispatch("pageshow");
    expect(vi.getTimerCount()).toBe(1);
    expect(textOf(getByTestId(panel.current, "inquiry-live-step"))).toContain("1,0 s");
    await vi.advanceTimersByTimeAsync(200);
    expect(textOf(getByTestId(panel.current, "inquiry-live-step"))).toContain("1,2 s");

    panel.unmount();
    mounted = undefined;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops the timer while the page is hidden and resumes when it is visible again", async () => {
    const late = deferred<InquiryReply>();
    const inquire = vi.fn<AskInquiry>().mockReturnValue(late.promise);
    await open(inquire);
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "Date"] });
    vi.setSystemTime(100_000);
    const { document, documentTarget } = browserGlobals();
    sendPending();
    const panel = mountPanel();
    mounted = panel;

    await vi.advanceTimersByTimeAsync(300);
    document.visibilityState = "hidden";
    document.hidden = true;
    documentTarget.dispatch("visibilitychange");
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(500);
    expect(textOf(getByTestId(panel.current, "inquiry-live-step"))).toContain("0,3 s");

    document.visibilityState = "visible";
    document.hidden = false;
    documentTarget.dispatch("visibilitychange");
    expect(vi.getTimerCount()).toBe(1);
    expect(textOf(getByTestId(panel.current, "inquiry-live-step"))).toContain("0,8 s");
  });

  it("stops the timer when permission is revoked and does not restart it while waiting", async () => {
    const late = deferred<InquiryReply>();
    const inquire = vi.fn<AskInquiry>().mockReturnValue(late.promise);
    const availability = vi
      .fn<() => Promise<InquiryAvailability>>()
      .mockResolvedValueOnce({ available: true, progress: false })
      .mockResolvedValue({ available: false, progress: false });
    await open(inquire, undefined, undefined, { inquiryAvailability: availability });
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "Date"] });
    vi.setSystemTime(100_000);
    sendPending();
    const panel = mountPanel();
    mounted = panel;

    expect(vi.getTimerCount()).toBe(1);
    refreshResultsPanelInquiries();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(100);
    expect(vi.getTimerCount()).toBe(0);
    const frozen = textOf(getByTestId(panel.current, "inquiry-live-step"));
    expect(frozen).toContain("0,1 s");
    await vi.advanceTimersByTimeAsync(300);
    expect(vi.getTimerCount()).toBe(0);
    expect(textOf(getByTestId(panel.current, "inquiry-live-step"))).toBe(frozen);
  });
});
