import * as React from "react";
import { Button, Caption1, Spinner } from "@fluentui/react-components";
import {
  CLEAR_FILTER_LABEL,
  DISCARD_ALL_LABEL,
  NO_RESULTS_IN_FILTER_MESSAGE,
  NO_RESULTS_MESSAGE,
  WORD_BUSY_NOTE,
} from "@stylistic/design";
import { ResultSuggestionCard } from "../ResultSuggestionCard";
import { ResultsSummaryChips } from "../ResultsSummaryChips";
import { ResultsSummaryStrip } from "../ResultsSummaryStrip";
import { ReviewToast } from "../ReviewToast";
import { useResultsPanel } from "./ResultsPanel.hooks";

/** Renders the filter area and the filtered suggestion list. */
export function ResultsPanel(): React.JSX.Element | null {
  const {
    acceptSuggestion,
    cards,
    classes,
    clearFilters,
    counts,
    discardFailures,
    discardSuggestion,
    filterPanelOpen,
    filterSelection,
    inquiry,
    isWordSlow,
    navigateToSuggestion,
    rejectSuggestion,
    sections,
    setFeedbackComment,
    setFilter,
    strip,
    summaryText,
    toast,
    toggleFeedback,
    toggleFilterPanel,
    update,
    visible,
    visibleCards,
  } = useResultsPanel();

  if (!visible) {
    return null;
  }

  const hasCards = cards.length > 0;
  const filterMatches = visibleCards.length > 0;

  return (
    <div className={classes.root} data-testid="results-panel">
      {strip ? (
        <ResultsSummaryStrip
          isFolding={strip.isFolding}
          key={strip.id}
          markedCount={strip.markedCount}
          profile={strip.profile}
        />
      ) : null}

      {hasCards ? (
        <ResultsSummaryChips
          counts={counts}
          isPanelOpen={filterPanelOpen}
          onClearSelection={clearFilters}
          onSelectionChange={setFilter}
          onTogglePanel={toggleFilterPanel}
          selection={filterSelection}
          summaryText={summaryText}
        />
      ) : null}

      {isWordSlow ? (
        <Spinner
          className={classes.wordSlow}
          data-testid="results-word-slow"
          label={WORD_BUSY_NOTE}
          labelPosition="after"
          size="extra-tiny"
        />
      ) : null}

      {filterMatches ? (
        sections.map((section) => (
          <section data-testid={`results-section-${section.id}`} key={section.id}>
            <div className={classes.sectionHeader}>
              <h3
                className={classes.sectionTitle}
                data-testid={`results-section-title-${section.id}`}
              >
                {section.title}
                <span
                  className={classes.sectionCount}
                  data-testid={`results-section-count-${section.id}`}
                >
                  {section.count}
                </span>
              </h3>
              {section.id === "failed" ? (
                <Button
                  appearance="subtle"
                  data-testid="results-discard-all"
                  onClick={discardFailures}
                  size="small"
                  type="button"
                >
                  {DISCARD_ALL_LABEL}
                </Button>
              ) : null}
            </div>
            <ul className={classes.list} data-testid={`results-list-${section.id}`}>
              {section.cards.map((card) => (
                <ResultSuggestionCard
                  card={card}
                  inquiry={inquiry}
                  key={card.suggestion.id}
                  onAccept={acceptSuggestion}
                  onDiscard={discardSuggestion}
                  onFeedbackCommentChange={setFeedbackComment}
                  onNavigate={navigateToSuggestion}
                  onReject={rejectSuggestion}
                  onToggleFeedback={toggleFeedback}
                  update={update}
                />
              ))}
            </ul>
          </section>
        ))
      ) : (
        <div className={classes.emptyWrap}>
          <Caption1 className={classes.empty} data-testid="results-empty">
            {hasCards ? NO_RESULTS_IN_FILTER_MESSAGE : NO_RESULTS_MESSAGE}
          </Caption1>
          {hasCards ? (
            <Button
              appearance="secondary"
              data-testid="results-filter-empty-clear"
              onClick={clearFilters}
              size="small"
              type="button"
            >
              {CLEAR_FILTER_LABEL}
            </Button>
          ) : null}
        </div>
      )}

      {toast ? (
        <ReviewToast
          actionLabel={toast.action?.label}
          key={toast.id}
          message={toast.message}
          onAction={toast.action?.run}
        />
      ) : null}
    </div>
  );
}
