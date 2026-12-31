import type { AskInquiry, InquiryReply } from "@stylistic/core";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  findElements,
  getByTestId,
  type AnyElement,
} from "../../../__tests__/ElementTreeTestHelper";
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
import { deferred, open } from "./InquiryPanelTestHelper";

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

/** Mounts the panel once so state persists across store changes. */
function mountPanel() {
  const rendered = renderHook(() => InquiryPanel() as AnyElement);
  return {
    get current(): AnyElement {
      return expand(rendered.result.current) as AnyElement;
    },
    unmount: rendered.unmount,
  };
}

/** The pending progress that leaves one finished step with a focusable detail button. */
const FINISHED_PENDING_STEP = [
  { kind: "search_rae" as const, state: "ok" as const, durationMs: 1400, query: "palabra" },
  { kind: "write_answer" as const, state: "running" as const, durationMs: 200 },
];

/** Opens a question waiting on the deferred reply, with a finished focusable step. */
async function openWaiting(
  late: ReturnType<typeof deferred<InquiryReply>>
): Promise<{ guard: { current: AnyElement }; field: { focus: ReturnType<typeof vi.fn> } }> {
  await open(vi.fn<AskInquiry>().mockReturnValue(late.promise), undefined, undefined, {
    inquiryAvailability: () => Promise.resolve({ available: true, progress: true }),
    inquiryProgress: () => Promise.resolve(FINISHED_PENDING_STEP),
  });
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "Date"] });
  vi.setSystemTime(100_000);
  editResultsPanelInquiry("¿Por qué?");
  void sendResultsPanelInquiry();
  await vi.advanceTimersByTimeAsync(500);
  const panel = mountPanel();
  mounted = panel;
  const question = getByTestId(panel.current, "inquiry-question");
  const field = { focus: vi.fn() };
  (question as unknown as { ref?: (element: unknown) => void }).ref?.(field);
  field.focus.mockClear();
  return { guard: panel, field };
}

/** The panel mounted by the current test, so it can be torn down between cases. */
let mounted: { unmount: () => void } | undefined;

/** Renders the same mounted panel again after a store change. */
function rerenderSame(panel: { current: AnyElement }, oldTree: AnyElement): AnyElement {
  const [line] = [getByTestId(oldTree, "inquiry-activity-line")];
  line?.props.onClick();
  return panel.current;
}

describe("InquiryPanel focus after a waiting step disappears", () => {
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

  it("sends focus to the retry button when the question fails while a waiting step had it", async () => {
    const late = deferred<InquiryReply>();
    const { guard, field } = await openWaiting(late);
    const waiting = guard.current;
    getByTestId(waiting, "inquiry-activity-pending").props.onFocus?.();

    late.reject(new Error("offline"));
    await vi.advanceTimersByTimeAsync(0);
    const failed = rerenderSame(guard, waiting);
    const retry = { focus: vi.fn() };
    (
      getByTestId(failed, "inquiry-retry") as unknown as {
        ref?: (element: unknown) => void;
      }
    ).ref?.(retry);

    expect(retry.focus).toHaveBeenCalledTimes(1);
    expect(field.focus).not.toHaveBeenCalled();
  });

  it("sends focus to the activity summary when the answer arrives while a waiting step had it", async () => {
    const late = deferred<InquiryReply>();
    const { guard, field } = await openWaiting(late);
    const waiting = guard.current;
    getByTestId(waiting, "inquiry-activity-pending").props.onFocus?.();

    late.resolve({
      threadId: "t",
      answer: "Sí.",
      elapsedMs: 1900,
      steps: [
        { kind: "search_rae", state: "ok", durationMs: 1400, query: "palabra" },
        { kind: "write_answer", state: "ok", durationMs: 500 },
      ],
    });
    await vi.advanceTimersByTimeAsync(0);
    const ended = rerenderSame(guard, waiting);
    const summary = { focus: vi.fn() };
    (
      getByTestId(ended, "inquiry-activity-toggle") as unknown as {
        ref?: (element: unknown) => void;
      }
    ).ref?.(summary);

    expect(summary.focus).toHaveBeenCalledTimes(1);
    expect(field.focus).not.toHaveBeenCalled();
  });

  it("sends focus to the question when the answer has no activity summary", async () => {
    const late = deferred<InquiryReply>();
    const { guard, field } = await openWaiting(late);
    const waiting = guard.current;
    getByTestId(waiting, "inquiry-activity-pending").props.onFocus?.();

    late.resolve({ threadId: "t", answer: "Sí." });
    await vi.advanceTimersByTimeAsync(0);
    rerenderSame(guard, waiting);

    expect(field.focus).toHaveBeenCalledTimes(1);
  });

  it("leaves focus alone when it was not on a waiting step or it moved elsewhere", async () => {
    const late = deferred<InquiryReply>();
    const { guard, field } = await openWaiting(late);
    const waiting = guard.current;

    late.reject(new Error("offline"));
    await vi.advanceTimersByTimeAsync(0);
    rerenderSame(guard, waiting);
    expect(field.focus).not.toHaveBeenCalled();

    resetResultsPanelState();
    vi.useRealTimers();
    mounted?.unmount();
    mounted = undefined;

    const second = deferred<InquiryReply>();
    const again = await openWaiting(second);
    const waitingAgain = again.guard.current;
    getByTestId(waitingAgain, "inquiry-activity-pending").props.onFocus?.();
    const otherControl = { tagName: "BUTTON" };
    vi.stubGlobal("document", {
      activeElement: otherControl,
      body: {},
      documentElement: {},
      visibilityState: "visible",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    second.resolve({
      threadId: "t",
      answer: "Sí.",
      steps: [{ kind: "write_answer", state: "ok", durationMs: 200 }],
    });
    await vi.advanceTimersByTimeAsync(0);
    const ended = rerenderSame(again.guard, waitingAgain);
    const summary = { focus: vi.fn() };
    (
      getByTestId(ended, "inquiry-activity-toggle") as unknown as {
        ref?: (element: unknown) => void;
      }
    ).ref?.(summary);

    expect(summary.focus).not.toHaveBeenCalled();
    expect(again.field.focus).not.toHaveBeenCalled();
  });

  it("follows long partial text only while at the end and scrolls to the end on stop", async () => {
    const late = deferred<InquiryReply>();
    let partial = "x".repeat(40);
    const progress = vi.fn().mockImplementation(async () => ({
      steps: [{ kind: "write_answer" as const, state: "running" as const, durationMs: 300 }],
      partial,
    }));
    await open(vi.fn<AskInquiry>().mockReturnValue(late.promise), undefined, undefined, {
      inquiryAvailability: () => Promise.resolve({ available: true, progress: true }),
      inquiryProgress: progress,
    });
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "Date"] });
    vi.setSystemTime(100_000);
    editResultsPanelInquiry("¿Por qué?");
    void sendResultsPanelInquiry();
    const panel = mountPanel();
    mounted = panel;
    const [bodyElement] = findElements(panel.current, (element) => element.props.role === "log");
    const body = { scrollTop: 100, scrollHeight: 200, clientHeight: 100, isConnected: true };
    (bodyElement as unknown as { ref: (element: unknown) => void }).ref(body);
    bodyElement.props.onScroll?.();
    body.scrollHeight = 800;
    await vi.advanceTimersByTimeAsync(600);
    expect(body.scrollTop).toBe(800);
    partial = "x".repeat(120);
    body.scrollHeight = 1400;
    await vi.advanceTimersByTimeAsync(500);
    expect(body.scrollTop).toBe(1400);
    body.scrollTop = 300;
    bodyElement.props.onScroll?.();
    partial = "x".repeat(180);
    body.scrollHeight = 2000;
    await vi.advanceTimersByTimeAsync(500);
    expect(body.scrollTop).toBe(300);
    const question = getByTestId(panel.current, "inquiry-question");
    const field = { focus: vi.fn() };
    (question as unknown as { ref?: (element: unknown) => void }).ref?.(field);
    vi.stubGlobal("document", {
      activeElement: field,
      body: {},
      documentElement: {},
      visibilityState: "visible",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    body.scrollHeight = 2600;
    getByTestId(panel.current, "inquiry-stop").props.onClick();
    await vi.advanceTimersByTimeAsync(100);
    expect(body.scrollTop).toBe(2600);
  });
});
