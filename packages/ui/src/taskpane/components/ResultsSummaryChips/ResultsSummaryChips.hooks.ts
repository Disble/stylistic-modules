import { useCallback, useEffect, useRef, useState } from "react";
import type { ResultsFilterSelection } from "@stylistic/core";
import { resolveFilterFocusTarget } from "./ResultsSummaryChips.helpers";
import { FILTER_FOCUS_TRIGGER, FILTER_RAIL_NO_SCROLL } from "./ResultsSummaryChips.constants";
import { useResultsSummaryChipsStyles } from "./ResultsSummaryChips.styles";
import type {
  FilterRailElements,
  FilterRailState,
  ResultsSummaryChipsClasses,
} from "./ResultsSummaryChips.types";

/** Returns Griffel classes for the filter area. */
export function useResultsSummaryChips(): ResultsSummaryChipsClasses {
  const styles = useResultsSummaryChipsStyles();
  return {
    root: styles.root,
    topRow: styles.topRow,
    trigger: styles.trigger,
    triggerExpanded: styles.triggerExpanded,
    triggerIcon: styles.triggerIcon,
    triggerText: styles.triggerText,
    triggerLabel: styles.triggerLabel,
    triggerBadge: styles.triggerBadge,
    selectedRow: styles.selectedRow,
    railWrap: styles.railWrap,
    railViewport: styles.railViewport,
    railTrack: styles.railTrack,
    railFade: styles.railFade,
    railFadeLeft: styles.railFadeLeft,
    railFadeRight: styles.railFadeRight,
    chip: styles.chip,
    chipActive: styles.chipActive,
    chipDefault: styles.chipDefault,
    chipLabel: styles.chipLabel,
    chipCount: styles.chipCount,
    chipRemoveIcon: styles.chipRemoveIcon,
    panel: styles.panel,
    group: styles.group,
    groupSpaced: styles.groupSpaced,
    groupLabel: styles.groupLabel,
    chipCloud: styles.chipCloud,
    panelFoot: styles.panelFoot,
  };
}

/** Keeps the closed active-filter row to one line, scrolled by its own viewport. */
export function useFilterRail(isPanelOpen: boolean, selection: ResultsFilterSelection) {
  const [rail, setRail] = useState<FilterRailState>(FILTER_RAIL_NO_SCROLL);
  const elementsRef = useRef<FilterRailElements>({ row: null, viewport: null });
  const observerRef = useRef<ResizeObserver | null>(null);

  const sync = useCallback((): void => {
    const { row, viewport } = elementsRef.current;
    if (!row || !viewport) return;
    const hasScroll = viewport.scrollWidth > row.clientWidth;
    const maxScroll = viewport.scrollWidth - viewport.clientWidth;
    const canLeft = hasScroll && viewport.scrollLeft > 0.5;
    const canRight = hasScroll && viewport.scrollLeft < maxScroll - 0.5;
    setRail((previous) =>
      previous.hasScroll === hasScroll &&
      previous.canLeft === canLeft &&
      previous.canRight === canRight
        ? previous
        : { hasScroll, canLeft, canRight }
    );
  }, []);

  const rowRef = useCallback(
    (element: HTMLDivElement | null): void => {
      elementsRef.current.row = element;
      observerRef.current?.disconnect();
      observerRef.current = null;
      if (element && typeof ResizeObserver !== "undefined") {
        const observer = new ResizeObserver(() => {
          sync();
        });
        observer.observe(element);
        observerRef.current = observer;
      }
      if (element) sync();
    },
    [sync]
  );

  const revealFocusedChip = useCallback(
    (event: FocusEvent): void => {
      const viewport = elementsRef.current.viewport;
      const target = event.target as HTMLElement | null;
      const chip = target?.closest("button");
      if (!viewport || !chip) return;
      const chipRect = chip.getBoundingClientRect();
      const viewportRect = viewport.getBoundingClientRect();
      let delta = 0;
      if (chipRect.left < viewportRect.left) {
        delta = Math.floor(chipRect.left - viewportRect.left);
      } else if (chipRect.right > viewportRect.right) {
        delta = Math.ceil(chipRect.right - viewportRect.right);
      }
      if (delta !== 0) {
        const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
        viewport.scrollLeft = Math.max(0, Math.min(maxScroll, viewport.scrollLeft + delta));
      }
      sync();
    },
    [sync]
  );

  const viewportRef = useCallback(
    (element: HTMLDivElement | null): void => {
      elementsRef.current.viewport?.removeEventListener("scroll", sync);
      elementsRef.current.viewport?.removeEventListener("focusin", revealFocusedChip);
      elementsRef.current.viewport = element;
      element?.addEventListener("scroll", sync, { passive: true });
      element?.addEventListener("focusin", revealFocusedChip);
      if (element) sync();
    },
    [sync, revealFocusedChip]
  );

  useEffect(() => {
    if (isPanelOpen) {
      setRail((previous) =>
        previous.hasScroll || previous.canLeft || previous.canRight
          ? FILTER_RAIL_NO_SCROLL
          : previous
      );
      return;
    }
    sync();
  }, [isPanelOpen, selection, sync]);

  useEffect(
    () => () => {
      observerRef.current?.disconnect();
      observerRef.current = null;
      elementsRef.current.viewport?.removeEventListener("scroll", sync);
      elementsRef.current.viewport?.removeEventListener("focusin", revealFocusedChip);
    },
    [sync, revealFocusedChip]
  );

  const scrollBy = (direction: -1 | 1): void => {
    const viewport = elementsRef.current.viewport;
    if (!viewport) return;
    const step = Math.max(48, Math.round(viewport.clientWidth * 0.8));
    const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    viewport.scrollLeft = Math.max(0, Math.min(maxScroll, viewport.scrollLeft + direction * step));
    sync();
  };

  return {
    rail,
    rowRef,
    viewportRef,
    onRailPrevious: () => scrollBy(-1),
    onRailNext: () => scrollBy(1),
  };
}

/** Keeps the focus destination after removing an active chip without losing it on rerender. */
export function useFilterFocus() {
  const pendingRef = useRef<number | null>(null);

  const triggerRef = (element: HTMLButtonElement | null): void => {
    if (element && pendingRef.current === FILTER_FOCUS_TRIGGER) {
      pendingRef.current = null;
      element.focus();
    }
  };

  const chipRef =
    (index: number) =>
    (element: HTMLButtonElement | null): void => {
      if (element && pendingRef.current === index) {
        pendingRef.current = null;
        element.focus();
      }
    };

  const requestFocusAfterRemoval = (removedIndex: number, remainingCount: number): void => {
    pendingRef.current = resolveFilterFocusTarget(removedIndex, remainingCount);
  };

  return { triggerRef, chipRef, requestFocusAfterRemoval };
}
