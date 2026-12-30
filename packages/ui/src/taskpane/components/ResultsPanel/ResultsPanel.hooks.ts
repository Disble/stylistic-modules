import {
  acceptResultsPanelSuggestion,
  cancelResultsPanelSuggestionEdit,
  clearResultsPanelInquiryReturn,
  editResultsPanelSuggestion,
  discardResultsPanelFailures,
  discardResultsPanelSuggestion,
  navigateResultsPanelSuggestion,
  openResultsPanelInquiry,
  rejectResultsPanelSuggestion,
  restoreResultsPanelSuggestion,
  saveResultsPanelSuggestion,
  setResultsPanelFeedbackComment,
  setResultsPanelSuggestionDraft,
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
import type { ResultSuggestionCardUpdateActions } from "../ResultSuggestionCard/ResultSuggestionCard.types";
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
  const update: ResultSuggestionCardUpdateActions | undefined =
    state.canUpdate === true
      ? {
          onCancel: cancelResultsPanelSuggestionEdit,
          onEdit: editResultsPanelSuggestion,
          onRestore: (cardId) => {
            void restoreResultsPanelSuggestion(cardId);
          },
          onSave: (cardId) => {
            void saveResultsPanelSuggestion(cardId);
          },
          onTextChange: setResultsPanelSuggestionDraft,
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
    update,
    visible: state.visible,
    visibleCards,
  };
}
