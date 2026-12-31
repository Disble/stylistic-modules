import { vi } from "vitest";
import type { Suggestion } from "@stylistic/ui";

/** Locator mock used by queueWrapper. */
let locateMock: { mockResolvedValueOnce(value: unknown): void } | undefined;

/** Sets the locator mock used by queueWrapper for the calling test file. */
export function setLocateMock(mock: { mockResolvedValueOnce(value: unknown): void }): void {
  locateMock = mock;
}

/** Builds one suggestion fixture. */
export function suggestion(overrides: Partial<Suggestion> = {}): Suggestion {
  return {
    id: "s1",
    context: "El perro corre.",
    anchor: "perro",
    suggestedText: "gato",
    justification: "Mas preciso",
    category: "Claridad",
    severity: "medium",
    type: "track-change",
    ...overrides,
  };
}

/** Builds a fake Word range with reviewed texts, font and search results. */
export function makeRange(options: {
  current: string;
  original: string;
  bold?: boolean | null;
  italic?: boolean | null;
  searchHits?: unknown[];
}) {
  return {
    text: options.current.replace(/\r$/u, ""),
    getReviewedText: vi.fn((kind: "Current" | "Original") => ({
      value: kind === "Current" ? options.current : options.original,
    })),
    load: vi.fn(),
    font: { bold: options.bold ?? false, italic: options.italic ?? false },
    search: vi.fn(() => ({ load: vi.fn(), items: options.searchHits ?? [] })),
    insertContentControl: vi.fn(),
  };
}

/** Builds a fake content control around a range. */
export function makeControl(tag: string, range: unknown) {
  return {
    tag,
    text: (range as { text?: string }).text ?? "",
    title: "",
    appearance: "",
    cannotDelete: false,
    load: vi.fn(),
    delete: vi.fn(),
    getRange: vi.fn(() => range),
  };
}

/** Builds one fake Word request context over mutable controls and tracking mode. */
export function makeContext(options: {
  wrapper?: {
    current: string;
    original: string;
    bold?: boolean | null;
    italic?: boolean | null;
  } | null;
  controls?: unknown[];
  trackingMode?: string;
  onInsert?: () => unknown;
  noInner?: boolean;
}) {
  const controls = options.controls ?? [];
  const innerControl =
    options.wrapper && !options.noInner
      ? {
          tag: "stylistic:track-change:s1",
          text: options.wrapper.current.replace(/\r$/u, ""),
          load: vi.fn(),
        }
      : null;
  const tracking = { mode: options.trackingMode ?? "trackAll" };
  const wrapperRange = makeRange({
    current: options.wrapper?.current ?? "gato",
    original: options.wrapper?.original ?? "perro",
    bold: options.wrapper?.bold,
    italic: options.wrapper?.italic,
  });
  if (options.onInsert) wrapperRange.insertContentControl.mockImplementation(options.onInsert);
  const wrapper = options.wrapper
    ? {
        tag: "stylistic-operational-wrapper:s1",
        title: "stylistic-meta-v2:{}",
        getRange: vi.fn(() => wrapperRange),
      }
    : null;
  const context = {
    document: {
      load: vi.fn(),
      get changeTrackingMode() {
        return tracking.mode;
      },
      set changeTrackingMode(value: string) {
        tracking.mode = value;
      },
      contentControls: {
        load: vi.fn(),
        get items() {
          return [...(innerControl ? [innerControl] : []), ...controls];
        },
        getByTag: vi.fn((tag: string) => {
          const items = [
            ...(innerControl && tag === innerControl.tag ? [innerControl] : []),
            ...controls.filter((control) => (control as { tag: string }).tag === tag),
          ];
          return {
            load: vi.fn(),
            items,
            getFirstOrNullObject: vi.fn(() =>
              items[0]
                ? { ...items[0], isNullObject: false, load: vi.fn() }
                : { isNullObject: true, load: vi.fn() }
            ),
          };
        }),
      },
    },
    sync: vi.fn(async () => undefined),
  };
  return { context, wrapper, controls, tracking };
}

/** Queues one locator response with the given wrapper. */
export function queueWrapper(wrapper: unknown) {
  locateMock!.mockResolvedValueOnce({
    candidates: wrapper ? [wrapper] : [],
    selectedCc: wrapper,
    locateStatus: wrapper ? "confirmed-pending" : "cc-not-found",
  });
}

/** Installs a Word global whose run consumes the provided contexts in order. */
export function installRuns(contexts: unknown[]) {
  const queue = [...contexts];
  const run = vi.fn(async (callback: (context: unknown) => Promise<unknown>) => {
    const context = queue.shift();
    if (!context) throw new Error("no scripted context");
    return callback(context);
  });
  (globalThis as unknown as { Word: unknown }).Word = {
    run,
    ChangeTrackingMode: { off: "off", trackAll: "trackAll", trackMine: "trackMine" },
  };
  return run;
}
