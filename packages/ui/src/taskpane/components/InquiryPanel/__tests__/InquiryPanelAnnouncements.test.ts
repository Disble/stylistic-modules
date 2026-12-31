import type { AskInquiry, InquiryReply } from "@stylistic/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findByTestId, findElements, getByTestId } from "../../../__tests__/ElementTreeTestHelper";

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
import {
  ask,
  deferred,
  open,
  press,
  render,
  SOURCED_REPLY,
  textOf,
  write,
} from "./InquiryPanelTestHelper";

describe("InquiryPanel live announcements", () => {
  beforeEach(() => {
    resetResultsPanelState();
  });

  afterEach(() => {
    resetResultsPanelState();
    vi.useRealTimers();
  });

  it("silences the conversation log, hides the ticking time and exposes a polite sr-only status", async () => {
    const late = deferred<InquiryReply>();
    await open(() => late.promise);
    write("¿Por qué?");
    const panel = render();
    const [log] = findElements(panel.current, (element) => element.props.role === "log");
    const status = getByTestId(panel.current, "inquiry-announcer");

    expect(log.props["aria-live"]).toBe("off");
    expect(status.props["aria-live"]).toBe("polite");
    expect(status.props.role).toBe("status");
    expect(status.props.className).toContain("sr");

    getByTestId(panel.current, "inquiry-send").props.onClick();
    const waiting = render().current;
    const live = getByTestId(waiting, "inquiry-live-step");
    const [elapsed] = findElements(
      live,
      (element) =>
        typeof element.props.className === "string" && element.props.className.includes("elapsed")
    );

    expect(elapsed.props["aria-hidden"]).toBe("true");
    expect(textOf(elapsed)).toMatch(/s$/);
    expect(textOf(getByTestId(waiting, "inquiry-announcer"))).toBe("Escribiendo la respuesta…");
  });

  it("announces the starting step once, never the ticking time, and then the end of the answer", async () => {
    const pending = deferred<InquiryReply>();
    const progress = vi
      .fn()
      .mockResolvedValueOnce([
        { kind: "search_rae", state: "running", durationMs: 0, query: "palabra" },
      ])
      .mockResolvedValue([
        { kind: "search_rae", state: "ok", durationMs: 1400, query: "palabra" },
        { kind: "write_answer", state: "running", durationMs: 100 },
      ]);
    await open(vi.fn<AskInquiry>().mockReturnValue(pending.promise), undefined, undefined, {
      inquiryAvailability: () => Promise.resolve({ available: true, progress: true }),
      inquiryProgress: progress,
    });
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "Date"] });
    vi.setSystemTime(100_000);

    write("¿Por qué?");
    press("Enter");
    await vi.advanceTimersByTimeAsync(0);
    expect(textOf(getByTestId(render().current, "inquiry-announcer"))).toBe(
      "Escribiendo la respuesta…"
    );

    await vi.advanceTimersByTimeAsync(500);
    const firstStep = textOf(getByTestId(render().current, "inquiry-announcer"));
    expect(firstStep).toBe("Buscando «palabra» en la RAE…");

    await vi.advanceTimersByTimeAsync(100);
    expect(textOf(getByTestId(render().current, "inquiry-announcer"))).toBe(firstStep);

    await vi.advanceTimersByTimeAsync(400);
    expect(textOf(getByTestId(render().current, "inquiry-announcer"))).toBe(
      "Escribiendo la respuesta…"
    );

    pending.resolve({
      threadId: "t",
      answer: "Sí.",
      steps: [{ kind: "write_answer", state: "ok", durationMs: 200 }],
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(textOf(getByTestId(render().current, "inquiry-announcer"))).toBe(
      "Respondió sin fuentes · 0,2 s"
    );
  });

  it("announces an interruption with its notice and keeps the notice visible without an error line", async () => {
    await open(() => Promise.reject(new Error("offline")));
    await ask("¿Por qué?");
    const tree = render().current;

    expect(textOf(getByTestId(tree, "inquiry-announcer"))).toBe(
      "Se cortó la conexión. Puedes reintentar."
    );
    expect(findByTestId(tree, "inquiry-error")).toHaveLength(0);
    expect(textOf(getByTestId(tree, "inquiry-notice"))).toContain("Se cortó la conexión");
  });

  it("announces the RAE summary when a lookup has no citations", async () => {
    await open(
      vi.fn<AskInquiry>().mockResolvedValue({
        threadId: "t",
        answer: "Sin citas.",
        steps: [{ kind: "search_rae", state: "ok", durationMs: 1100, query: "palabra" }],
        elapsedMs: 11600,
      })
    );
    await ask("¿Por qué?");
    const tree = render().current;
    expect(textOf(getByTestId(tree, "inquiry-activity-toggle"))).toBe(
      "Consultó la RAE · Sin citas · 11,6 s"
    );
    expect(textOf(getByTestId(tree, "inquiry-announcer"))).toBe(
      "Consultó la RAE · Sin citas · 11,6 s"
    );
  });

  it("announces the web permission in the polite status", async () => {
    await open(vi.fn<AskInquiry>().mockResolvedValue(SOURCED_REPLY));
    await ask("¿Por qué?");
    const status = getByTestId(render().current, "inquiry-announcer");

    expect(textOf(status)).toContain("Consultó 2 fuentes");
    expect(textOf(status)).toContain("¿Quieres que busque en la web?");
  });
});
