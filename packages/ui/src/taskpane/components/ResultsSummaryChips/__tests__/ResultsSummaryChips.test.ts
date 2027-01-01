import { renderHook } from "../../../__tests__/HookRuntimeTestHelper";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NO_RESULTS_FILTER } from "@stylistic/core";
import type { ResultsFilterCounts, ResultsFilterSelection } from "@stylistic/core";
import {
  findByTestId,
  findElements,
  getByTestId,
  type AnyElement,
} from "../../../__tests__/ElementTreeTestHelper";

vi.mock("../ResultsSummaryChips.styles", async () => {
  const { styleSlots } = await import("../../../__tests__/StyleSlotsTestHelper");
  return { useResultsSummaryChipsStyles: () => styleSlots() };
});

import { ResultsFilterGroup } from "../../ResultsFilterGroup";
import { ResultsSummaryChips } from "../ResultsSummaryChips";

/** Counts of the synthetic artboard matrix. */
const COUNTS: ResultsFilterCounts = {
  categoriesAll: 284,
  statesAll: 284,
  categories: {
    estilo: 112,
    puntuacion: 47,
    lexico: 38,
    gramatica: 31,
    tipografia: 0,
    ortografia: 56,
  },
  states: { pending: 70, accepted: 128, rejected: 74, failed: 12 },
};

/** Minimal row element the rail observes for resize. */
type FakeRow = { clientWidth: number };

/** Minimal scroll viewport element: owns scrollLeft and emits scroll like a browser. */
type FakeViewport = {
  clientWidth: number;
  scrollWidth: number;
  scrollLeft: number;
  left: number;
  right: number;
  getBoundingClientRect: () => { left: number; right: number };
  addEventListener: (event: string, handler: (payload?: unknown) => void) => void;
  removeEventListener: (event: string, handler: (payload?: unknown) => void) => void;
  emit: (event: string, payload?: unknown) => void;
  emitScroll: () => void;
};

/** Builds a fake row element with the given width. */
function fakeRow(clientWidth: number): FakeRow {
  return { clientWidth };
}

/** Builds a fake scroll viewport whose scrollLeft clamps to its content like a browser. */
function fakeViewport(clientWidth: number, scrollWidth: number): FakeViewport {
  const listeners = new Map<string, Array<(payload?: unknown) => void>>();
  let scrollLeft = 0;
  const viewport: FakeViewport = {
    clientWidth,
    scrollWidth,
    left: 100,
    right: 100 + clientWidth,
    getBoundingClientRect() {
      return { left: viewport.left, right: viewport.right };
    },
    get scrollLeft() {
      return scrollLeft;
    },
    set scrollLeft(value: number) {
      const max = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      scrollLeft = Math.max(0, Math.min(max, value));
    },
    addEventListener(event, handler) {
      const list = listeners.get(event) ?? [];
      list.push(handler);
      listeners.set(event, list);
    },
    removeEventListener(event, handler) {
      listeners.set(
        event,
        (listeners.get(event) ?? []).filter((entry) => entry !== handler)
      );
    },
    emit(event, payload) {
      for (const handler of listeners.get(event) ?? []) handler(payload);
    },
    emitScroll() {
      for (const handler of listeners.get("scroll") ?? []) handler();
    },
  };
  return viewport;
}

/** Expands the nested stateless filter group elements so node tests can inspect their DOM. */
function expandGroups(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(expandGroups);
  if (!React.isValidElement<Record<string, unknown>>(value)) return value;
  if (value.type === ResultsFilterGroup) {
    return expandGroups(
      ResultsFilterGroup(value.props as React.ComponentProps<typeof ResultsFilterGroup>)
    );
  }
  if (value.props.children === undefined) return value;
  return React.cloneElement(value, {
    ...value.props,
    children: expandGroups(value.props.children),
  });
}

/** Collects the text of a rendered element tree. */
function textOf(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(textOf).join("");
  if (React.isValidElement<Record<string, unknown>>(value)) return textOf(value.props.children);
  return "";
}

/** Calls the React ref of an element with a fake DOM node. */
function attachRef(element: AnyElement, target: unknown): void {
  const ref = (element as unknown as { ref?: unknown }).ref;
  if (typeof ref === "function") ref(target);
  else if (ref && typeof ref === "object" && "current" in ref) {
    (ref as { current: unknown }).current = target;
  }
}

/** Renders the filter area with real selection and panel state for interaction tests. */
function setup(
  initial: {
    selection?: ResultsFilterSelection;
    open?: boolean;
    summaryText?: string;
  } = {}
) {
  const changes: ResultsFilterSelection[] = [];
  let clearCalls = 0;
  let toggleCalls = 0;
  const rendered = renderHook(() => {
    const [selection, setSelection] = React.useState<ResultsFilterSelection>(
      initial.selection ?? NO_RESULTS_FILTER
    );
    const [isPanelOpen, setPanelOpen] = React.useState(initial.open ?? false);
    return ResultsSummaryChips({
      selection,
      counts: COUNTS,
      isPanelOpen,
      summaryText: initial.summaryText ?? "3 sugerencias",
      onSelectionChange: (next) => {
        changes.push(next);
        setSelection(next);
      },
      onClearSelection: () => {
        clearCalls += 1;
        setSelection(NO_RESULTS_FILTER);
      },
      onTogglePanel: () => {
        toggleCalls += 1;
        setPanelOpen((open) => !open);
      },
    });
  });
  return {
    tree: () => expandGroups(rendered.result.current) as AnyElement,
    changes,
    clearCalls: () => clearCalls,
    toggleCalls: () => toggleCalls,
  };
}

/** Finds the native chips with the given test id, in document order. */
function buttonsByTestId(tree: AnyElement, prefix: string): AnyElement[] {
  return findElements(
    tree,
    (element) =>
      typeof element.props["data-testid"] === "string" &&
      (element.props["data-testid"] as string).startsWith(prefix) &&
      element.type === "button"
  );
}

/** A controllable fake ResizeObserver for rail adaptation tests. */
class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  observed: unknown[] = [];

  constructor(private readonly callback: () => void) {
    FakeResizeObserver.instances.push(this);
  }

  observe(element: unknown): void {
    this.observed.push(element);
  }

  disconnect(): void {
    this.observed = [];
  }

  notify(): void {
    this.callback();
  }
}

/** The ResizeObserver global before a test replaces it with FakeResizeObserver. */
const originalResizeObserver = (globalThis as { ResizeObserver?: unknown }).ResizeObserver;

afterEach(() => {
  if (originalResizeObserver === undefined) {
    delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
  } else {
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = originalResizeObserver;
  }
  FakeResizeObserver.instances = [];
});

describe("ResultsSummaryChips", () => {
  it("labels the toolbar with the summary, or a generic label without one", () => {
    expect(setup().tree().props["aria-label"]).toBe("3 sugerencias");
    expect(setup({ summaryText: "" }).tree().props["aria-label"]).toBe("Filtrar sugerencias");
  });

  it("closed without filters shows Filtros without count, the default Todas chip and no panel", () => {
    const { tree } = setup();
    const current = tree();
    const trigger = getByTestId(current, "results-filters-trigger");
    const defaultChip = getByTestId(current, "results-filter-default");

    expect(textOf(trigger)).toBe("Filtros");
    expect(trigger.props["aria-expanded"]).toBe(false);
    expect(trigger.props["aria-controls"]).toBe("results-filter-panel");
    expect(defaultChip.type).toBe("span");
    expect(defaultChip.props["aria-label"]).toBe("Filtro por defecto: Todas");
    expect(textOf(defaultChip)).toBe("Todas");
    expect(findByTestId(current, "results-filter-panel")).toHaveLength(0);
    expect(buttonsByTestId(current, "results-remove-filter-")).toHaveLength(0);
  });

  it("closed with chosen filters shows Filtros (n) and removable chips that say what they remove", () => {
    const { tree } = setup({
      selection: { categories: ["estilo", "ortografia"], states: ["rejected", "failed"] },
    });
    const current = tree();
    const trigger = getByTestId(current, "results-filters-trigger");
    const removers = buttonsByTestId(current, "results-remove-filter-");

    expect(textOf(trigger)).toBe("Filtros (4)");
    expect(removers.map((chip) => chip.props["aria-label"])).toEqual([
      "Quitar filtro: Estilo",
      "Quitar filtro: Ortografía",
      "Quitar filtro: Rechazadas",
      "Quitar filtro: No aplicadas",
    ]);
    expect(findByTestId(current, "results-filter-default")).toHaveLength(0);
  });

  it("combines Por revisar with Estilo and removes only the state chip", () => {
    const { tree } = setup({ open: true });
    const labels = () =>
      buttonsByTestId(tree(), "results-remove-filter-").map((chip) => chip.props["aria-label"]);
    getByTestId(tree(), "results-filter-option-states-pending").props.onClick();
    getByTestId(tree(), "results-filter-option-categories-estilo").props.onClick();
    getByTestId(tree(), "results-filters-trigger").props.onClick();
    expect(textOf(getByTestId(tree(), "results-filters-trigger"))).toBe("Filtros (2)");
    expect(labels()).toEqual(["Quitar filtro: Estilo", "Quitar filtro: Por revisar"]);
    getByTestId(tree(), "results-remove-filter-states-pending").props.onClick();
    expect(labels()).toEqual(["Quitar filtro: Estilo"]);
  });

  it("removes a chip and brings Todas back when the last one goes", () => {
    const { tree, changes } = setup({ selection: { categories: ["ortografia"], states: [] } });

    buttonsByTestId(tree(), "results-remove-filter-")[0]?.props.onClick();

    expect(changes[changes.length - 1]).toEqual(NO_RESULTS_FILTER);
    expect(textOf(getByTestId(tree(), "results-filters-trigger"))).toBe("Filtros");
    expect(textOf(getByTestId(tree(), "results-filter-default"))).toBe("Todas");
  });

  it("opens the inline panel with every filter and its count, stays open while choosing, and only the button closes it", () => {
    const { tree, toggleCalls } = setup();

    getByTestId(tree(), "results-filters-trigger").props.onClick();
    let current = tree();
    expect(toggleCalls()).toBe(1);
    expect(getByTestId(current, "results-filters-trigger").props["aria-expanded"]).toBe(true);
    expect(findByTestId(current, "results-filter-selected-row")).toHaveLength(0);

    const panel = getByTestId(current, "results-filter-panel");
    expect(panel.props.id).toBe("results-filter-panel");
    expect(panel.props.role).toBe("region");
    expect(panel.props["aria-label"]).toBe("Opciones de filtro");
    expect(textOf(current)).toContain("Categoría");
    expect(textOf(current)).toContain("Estado");
    expect(textOf(current)).not.toContain("Alta");
    expect(textOf(current)).not.toContain("Media");
    expect(textOf(current)).not.toContain("Baja");

    const categoryOptions = buttonsByTestId(current, "results-filter-option-categories-");
    const stateOptions = buttonsByTestId(current, "results-filter-option-states-");
    expect(categoryOptions.map(textOf)).toEqual([
      "Todas284",
      "Estilo112",
      "Puntuación47",
      "Léxico38",
      "Gramática31",
      "Tipografía0",
      "Ortografía56",
    ]);
    expect(stateOptions.map(textOf)).toEqual([
      "Todas284",
      "Por revisar70",
      "Aceptadas128",
      "Rechazadas74",
      "No aplicadas12",
    ]);
    const categoryPressed = categoryOptions.map((option) => option.props["aria-pressed"]);
    expect(categoryPressed).toEqual([true, false, false, false, false, false, false]);
    const statePressed = stateOptions.map((option) => option.props["aria-pressed"]);
    expect(statePressed).toEqual([true, false, false, false, false]);

    getByTestId(current, "results-filter-option-categories-estilo").props.onClick();
    current = tree();
    expect(toggleCalls()).toBe(1);
    expect(findByTestId(current, "results-filter-panel")).toHaveLength(1);
    expect(
      getByTestId(current, "results-filter-option-categories-estilo").props["aria-pressed"]
    ).toBe(true);
    expect(getByTestId(current, "results-filter-option-categories-all").props["aria-pressed"]).toBe(
      false
    );

    getByTestId(current, "results-filter-option-states-failed").props.onClick();
    current = tree();
    expect(getByTestId(current, "results-filters-trigger").props["aria-expanded"]).toBe(true);

    getByTestId(current, "results-filter-option-categories-all").props.onClick();
    current = tree();
    expect(getByTestId(current, "results-filter-option-states-failed").props["aria-pressed"]).toBe(
      true
    );
    expect(getByTestId(current, "results-filter-option-categories-all").props["aria-pressed"]).toBe(
      true
    );

    getByTestId(current, "results-filters-trigger").props.onClick();
    current = tree();
    expect(toggleCalls()).toBe(2);
    expect(getByTestId(current, "results-filters-trigger").props["aria-expanded"]).toBe(false);
    expect(findByTestId(current, "results-filter-panel")).toHaveLength(0);
    expect(findByTestId(current, "results-filter-selected-row")).toHaveLength(1);
  });

  it("keeps Limpiar filtros disabled with nothing to clear and clears every filter from the open panel", () => {
    const { tree, clearCalls } = setup({ open: true });

    expect(getByTestId(tree(), "results-filters-clear").props.disabled).toBe(true);

    getByTestId(tree(), "results-filter-option-categories-estilo").props.onClick();
    expect(getByTestId(tree(), "results-filters-clear").props.disabled).toBe(false);

    getByTestId(tree(), "results-filters-clear").props.onClick();
    expect(clearCalls()).toBe(1);
    expect(findByTestId(tree(), "results-filter-panel")).toHaveLength(1);
    expect(getByTestId(tree(), "results-filters-clear").props.disabled).toBe(true);
    expect(getByTestId(tree(), "results-filters-trigger").props["aria-expanded"]).toBe(true);
  });

  it("scrolls the viewport by about one visible width per arrow and derives fades and arrows from scrollLeft", () => {
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
    const allCategories = [
      "estilo",
      "puntuacion",
      "lexico",
      "gramatica",
      "tipografia",
      "ortografia",
    ];
    const { tree } = setup({
      selection: {
        categories: allCategories,
        states: ["accepted", "rejected", "failed"],
      },
    });
    const row = fakeRow(288);
    const viewport = fakeViewport(240, 802);
    let current = tree();
    attachRef(getByTestId(current, "results-filter-selected-row"), row);
    attachRef(getByTestId(current, "results-filter-rail-viewport"), viewport);

    current = tree();
    expect(findByTestId(current, "results-filter-rail-prev")).toHaveLength(1);
    expect(getByTestId(current, "results-filter-rail-prev").props.disabled).toBe(true);
    expect(getByTestId(current, "results-filter-rail-next").props.disabled).toBe(false);
    expect(getByTestId(current, "results-filter-rail-track").props.style).toBeUndefined();
    expect(findByTestId(current, "results-filter-fade-left")).toHaveLength(0);
    expect(findByTestId(current, "results-filter-fade-right")).toHaveLength(1);

    getByTestId(current, "results-filter-rail-next").props.onClick();
    expect(viewport.scrollLeft).toBe(192);
    current = tree();
    expect(getByTestId(current, "results-filter-rail-track").props.style).toBeUndefined();
    expect(getByTestId(current, "results-filter-rail-prev").props.disabled).toBe(false);
    expect(getByTestId(current, "results-filter-rail-next").props.disabled).toBe(false);
    expect(findByTestId(current, "results-filter-fade-left")).toHaveLength(1);
    expect(findByTestId(current, "results-filter-fade-right")).toHaveLength(1);

    getByTestId(current, "results-filter-rail-next").props.onClick();
    getByTestId(tree(), "results-filter-rail-next").props.onClick();
    current = tree();
    expect(viewport.scrollLeft).toBe(562);
    expect(getByTestId(current, "results-filter-rail-next").props.disabled).toBe(true);
    expect(findByTestId(current, "results-filter-fade-left")).toHaveLength(1);
    expect(findByTestId(current, "results-filter-fade-right")).toHaveLength(0);

    getByTestId(current, "results-filter-rail-prev").props.onClick();
    current = tree();
    expect(viewport.scrollLeft).toBe(370);
    getByTestId(current, "results-filter-rail-prev").props.onClick();
    getByTestId(tree(), "results-filter-rail-prev").props.onClick();
    current = tree();
    expect(viewport.scrollLeft).toBe(0);
    expect(getByTestId(current, "results-filter-rail-prev").props.disabled).toBe(true);

    viewport.scrollLeft = 300;
    viewport.emitScroll();
    current = tree();
    expect(getByTestId(current, "results-filter-rail-prev").props.disabled).toBe(false);
    expect(getByTestId(current, "results-filter-rail-next").props.disabled).toBe(false);
    expect(findByTestId(current, "results-filter-fade-left")).toHaveLength(1);
    expect(findByTestId(current, "results-filter-fade-right")).toHaveLength(1);

    viewport.scrollLeft = viewport.scrollWidth - viewport.clientWidth;
    viewport.emitScroll();
    current = tree();
    expect(getByTestId(current, "results-filter-rail-prev").props.disabled).toBe(false);
    expect(getByTestId(current, "results-filter-rail-next").props.disabled).toBe(true);
  });

  it("scrolls a focused chip fully into view on focusin and updates the arrows", () => {
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
    const { tree } = setup({
      selection: {
        categories: ["estilo", "puntuacion", "lexico", "gramatica", "tipografia", "ortografia"],
        states: ["accepted", "rejected", "failed"],
      },
    });
    const row = fakeRow(288);
    const viewport = fakeViewport(240, 802);
    let current = tree();
    attachRef(getByTestId(current, "results-filter-selected-row"), row);
    attachRef(getByTestId(current, "results-filter-rail-viewport"), viewport);

    const rightChip = {
      closest: () => rightChip,
      getBoundingClientRect: () => ({ left: 300, right: 380 }),
    };
    viewport.emit("focusin", { target: rightChip });
    current = tree();
    expect(viewport.scrollLeft).toBe(40);
    expect(getByTestId(current, "results-filter-rail-prev").props.disabled).toBe(false);

    viewport.left = 140;
    viewport.right = 380;
    const leftChip = {
      closest: () => leftChip,
      getBoundingClientRect: () => ({ left: 120, right: 180 }),
    };
    viewport.emit("focusin", { target: leftChip });
    expect(viewport.scrollLeft).toBe(20);

    const visibleChip = {
      closest: () => visibleChip,
      getBoundingClientRect: () => ({ left: 160, right: 220 }),
    };
    viewport.emit("focusin", { target: visibleChip });
    expect(viewport.scrollLeft).toBe(20);
  });

  it("has no arrows when the chips fit, and adapts when the pane resizes or is shown again", () => {
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
    const { tree } = setup({
      selection: { categories: ["estilo", "ortografia"], states: [] },
    });
    const row = fakeRow(288);
    const viewport = fakeViewport(288, 154);
    let current = tree();
    attachRef(getByTestId(current, "results-filter-selected-row"), row);
    attachRef(getByTestId(current, "results-filter-rail-viewport"), viewport);

    current = tree();
    expect(findByTestId(current, "results-filter-rail-prev")).toHaveLength(0);
    expect(findByTestId(current, "results-filter-rail-next")).toHaveLength(0);
    expect(FakeResizeObserver.instances).toHaveLength(1);

    row.clientWidth = 150;
    viewport.clientWidth = 102;
    FakeResizeObserver.instances[0]?.notify();
    current = tree();
    expect(findByTestId(current, "results-filter-rail-prev")).toHaveLength(1);
    expect(getByTestId(current, "results-filter-rail-next").props.disabled).toBe(false);

    row.clientWidth = 0;
    viewport.clientWidth = 0;
    viewport.scrollWidth = 0;
    FakeResizeObserver.instances[0]?.notify();
    current = tree();
    expect(findByTestId(current, "results-filter-rail-next")).toHaveLength(0);

    row.clientWidth = 288;
    viewport.clientWidth = 240;
    viewport.scrollWidth = 802;
    FakeResizeObserver.instances[0]?.notify();
    current = tree();
    expect(findByTestId(current, "results-filter-rail-prev")).toHaveLength(1);

    row.clientWidth = 288;
    viewport.clientWidth = 288;
    viewport.scrollWidth = 154;
    FakeResizeObserver.instances[0]?.notify();
    current = tree();
    expect(findByTestId(current, "results-filter-rail-prev")).toHaveLength(0);
  });

  it("moves focus to the next chip after removing one", () => {
    const { tree } = setup({
      selection: { categories: ["estilo", "ortografia", "gramatica"], states: [] },
    });
    getByTestId(tree(), "results-remove-filter-categories-ortografia").props.onClick();
    const afterRemoval = buttonsByTestId(tree(), "results-remove-filter-categories-");
    expect(afterRemoval).toHaveLength(2);
    const styleFocus = fakeFocus();
    const grammarFocus = fakeFocus();
    attachRef(afterRemoval[0] as AnyElement, styleFocus.element);
    attachRef(afterRemoval[1] as AnyElement, grammarFocus.element);
    expect(grammarFocus.focus).toHaveBeenCalledTimes(1);
    expect(styleFocus.focus).not.toHaveBeenCalled();
  });

  it("moves focus to the previous chip after removing the last one", () => {
    const { tree } = setup({
      selection: { categories: ["estilo", "ortografia", "gramatica"], states: [] },
    });
    getByTestId(tree(), "results-remove-filter-categories-gramatica").props.onClick();
    const afterRemoval = buttonsByTestId(tree(), "results-remove-filter-categories-");
    expect(afterRemoval).toHaveLength(2);
    const styleFocus = fakeFocus();
    const spellingFocus = fakeFocus();
    attachRef(afterRemoval[0] as AnyElement, styleFocus.element);
    attachRef(afterRemoval[1] as AnyElement, spellingFocus.element);
    expect(spellingFocus.focus).toHaveBeenCalledTimes(1);
    expect(styleFocus.focus).not.toHaveBeenCalled();
  });

  it("moves focus to the Filtros button after removing the last active filter", () => {
    const { tree } = setup({ selection: { categories: ["estilo"], states: [] } });
    getByTestId(tree(), "results-remove-filter-categories-estilo").props.onClick();
    const triggerFocus = fakeFocus();
    attachRef(getByTestId(tree(), "results-filters-trigger"), triggerFocus.element);
    expect(triggerFocus.focus).toHaveBeenCalledTimes(1);
  });
});

/** Creates a fake element that records focus calls. */
function fakeFocus(): {
  element: { focus: ReturnType<typeof vi.fn> };
  focus: ReturnType<typeof vi.fn>;
} {
  const focus = vi.fn();
  return { element: { focus }, focus };
}
