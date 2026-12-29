import {
  acceptResultsPanelSuggestion,
  clearResultsPanelInquiryReturn,
  discardResultsPanelFailures,
  discardResultsPanelSuggestion,
  navigateResultsPanelSuggestion,
  openResultsPanelInquiry,
  rejectResultsPanelSuggestion,
  setResultsPanelFeedbackComment,
  setResultsPanelFilter,
  toggleResultsPanelFeedback,
  useResultsPanelStore,
} from "../../ResultsPanelStore";
import {
  computeResultsPanelChipCounts,
  selectResultsPanelVisibleCards,
} from "../../ResultsPanelFilters";
import { useHostTasksSlow } from "../../HostTaskQueue";
import { buildResultsPanelSections } from "./ResultsPanel.helpers";
import { useResultsPanelStyles } from "./ResultsPanel.styles";
import type { InquiryEntryActions } from "../InquiryEntry";
import type { ResultsPanelClasses } from "./ResultsPanel.types";

/** React hook for the results-panel store, derived selectors, and interaction commands. */
export function useResultsPanel() {
  const state = useResultsPanelStore();
  const styles = useResultsPanelStyles();
  const classes: ResultsPanelClasses = {
    root: styles.root,
    list: styles.list,
    empty: styles.empty,
    wordSlow: styles.wordSlow,
    sectionHeader: styles.sectionHeader,
    sectionTitle: styles.sectionTitle,
    sectionCount: styles.sectionCount,
  };
  const isWordSlow = useHostTasksSlow();

  const counts = computeResultsPanelChipCounts(state.cards);
  const visibleCards = selectResultsPanelVisibleCards(state.cards, state.activeFilter);

  const inquiry: InquiryEntryActions | undefined = state.canInquire
    ? {
        returningCardId: state.inquiryReturnCardId,
        onOpen: openResultsPanelInquiry,
        onReturned: clearResultsPanelInquiryReturn,
      }
    : undefined;

  return {
    activeFilter: state.activeFilter,
    acceptSuggestion: acceptResultsPanelSuggestion,
    cards: state.cards,
    classes,
    counts,
    discardFailures: discardResultsPanelFailures,
    discardSuggestion: discardResultsPanelSuggestion,
    inquiry,
    isWordSlow,
    navigateToSuggestion: navigateResultsPanelSuggestion,
    rejectSuggestion: rejectResultsPanelSuggestion,
    setFeedbackComment: setResultsPanelFeedbackComment,
    sections: buildResultsPanelSections(visibleCards),
    setFilter: setResultsPanelFilter,
    strip: state.strip,
    summaryText: state.summaryText,
    toast: state.toast,
    toggleFeedback: toggleResultsPanelFeedback,
    visible: state.visible,
    visibleCards,
  };
}
