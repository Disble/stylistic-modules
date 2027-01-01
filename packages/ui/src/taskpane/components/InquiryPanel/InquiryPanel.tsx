import * as React from "react";
import { ArrowLeftRegular, GlobeRegular } from "@fluentui/react-icons";
import { InquiryActivity } from "../InquiryActivity";
import { InquiryAttempt } from "../InquiryAttempt";
import { useInquiryAnswer } from "../InquiryAnswer/InquiryAnswer.hooks";
import { InquiryComposer } from "../InquiryComposer";
import { InquiryReference } from "../InquiryReference";
import { InquiryTurn, revealQuestion } from "../InquiryTurn";
import { INQUIRY_PANEL_COPY, INQUIRY_QUESTION_MAX_LENGTH } from "./InquiryPanel.constants";
import { selectedCitationKey, selectedSourceNumber } from "./InquiryPanel.helpers";
import { useInquiryPanel } from "./InquiryPanel.hooks";

/**
 * Renders the conversation about one pending card over the whole pane: the card
 * as a foldable reference, the exchanges and the question field. Nothing here
 * resolves the card or touches the document.
 */
export function InquiryPanel(): React.JSX.Element | null {
  const view = useInquiryPanel();
  const answerClasses = useInquiryAnswer();
  const { classes, inquiry, selection } = view;

  if (!inquiry) {
    return null;
  }

  const sent = { card: inquiry.initialCard, surrounding: inquiry.surrounding };
  const permission = inquiry.canAllowWeb ? (
    <div className={classes.permission} data-testid="inquiry-web-prompt">
      <p className={classes.permissionQuestion}>{INQUIRY_PANEL_COPY.webQuestion}</p>
      <div className={classes.permissionActions}>
        <button
          className={classes.permissionAction}
          data-testid="inquiry-allow-web"
          onClick={view.onAllowWeb}
          type="button"
        >
          <GlobeRegular aria-hidden="true" className={classes.icon} />
          {INQUIRY_PANEL_COPY.webAllow}
        </button>
        <button
          className={classes.permissionAction}
          data-testid="inquiry-decline-web"
          onClick={view.onDeclineWeb}
          type="button"
        >
          {INQUIRY_PANEL_COPY.webDecline}
        </button>
      </div>
      <p className={classes.webNote}>{INQUIRY_PANEL_COPY.webNote}</p>
    </div>
  ) : undefined;

  return (
    <section
      aria-label={INQUIRY_PANEL_COPY.title}
      className={classes.root}
      data-testid="inquiry-panel"
      onKeyDown={view.onPanelKeyDown}
    >
      <header className={classes.header}>
        <button
          aria-label={INQUIRY_PANEL_COPY.back}
          className={classes.back}
          onClick={view.onBack}
          type="button"
        >
          <ArrowLeftRegular aria-hidden="true" className={classes.icon} />
        </button>
        <h1 className={classes.title}>{INQUIRY_PANEL_COPY.title}</h1>
      </header>

      <InquiryReference
        card={inquiry.card}
        isOpen={view.isReferenceOpen}
        onToggle={view.onToggleReference}
      />

      <div
        aria-label={INQUIRY_PANEL_COPY.conversation}
        aria-live="off"
        className={classes.body}
        onScroll={view.onBodyScroll}
        ref={view.onBodyRef}
        role="log"
        tabIndex={0}
      >
        <div className={classes.log}>
          {inquiry.history.map((entry, index) =>
            entry.kind === "turn" ? (
              <InquiryTurn
                alternativeBase={(optionIndex) => view.alternativeBase(entry.id, optionIndex)}
                card={inquiry.initialCard}
                isActivityOpen={view.isActivityOpen(entry.id)}
                isAlternativeOpen={(optionIndex) => view.isAlternativeOpen(entry.id, optionIndex)}
                isDetailOpen={(stepIndex) => view.isDetailOpen(entry.id, stepIndex)}
                isSourcesOpen={view.isSourcesOpen(entry.id)}
                key={`turn-${entry.id}`}
                onCitationRef={(number, citationKey, element) =>
                  view.onCitationRef(entry.id, number, citationKey, element)
                }
                onOpenCitation={(number, citationKey) =>
                  view.onOpenCitation(entry.id, number, citationKey)
                }
                onOpenOriginal={view.onOpenOriginal}
                onReturnToPassage={(number) => view.onReturnToPassage(entry.id, number)}
                onSelectAlternativeBase={(optionIndex, base) =>
                  view.onSelectAlternativeBase(entry.id, optionIndex, base)
                }
                onToggleActivity={() => view.onToggleActivity(entry.id)}
                onSummaryRef={view.onSummaryRef}
                onToggleAlternative={(optionIndex) =>
                  view.onToggleAlternative(entry.id, optionIndex)
                }
                onToggleDetail={(stepIndex) => view.onToggleDetail(entry.id, stepIndex)}
                onToggleSources={() => view.onToggleSources(entry.id)}
                onUseAlternative={view.canUseAlternative ? view.onUseAlternative : undefined}
                permission={index === inquiry.history.length - 1 ? permission : undefined}
                selectedCitationKey={selectedCitationKey(selection, entry.id)}
                selectedSource={selectedSourceNumber(selection, entry.id)}
                selectionFocus={selection?.focus}
                sent={sent}
                turn={entry.turn}
              />
            ) : (
              <InquiryAttempt
                attempt={entry.attempt}
                isActivityOpen={view.isActivityOpen(entry.id)}
                isDetailOpen={(stepIndex) => view.isDetailOpen(entry.id, stepIndex)}
                key={`attempt-${entry.id}`}
                models={inquiry.models}
                onChangeModel={view.onChangeModel}
                onRetry={view.onRetry}
                onToggleActivity={() => view.onToggleActivity(entry.id)}
                onToggleDetail={(stepIndex) => view.onToggleDetail(entry.id, stepIndex)}
                retryRef={
                  index === inquiry.history.length - 1 && !inquiry.pending
                    ? view.onRetryRef
                    : undefined
                }
                selectedModel={inquiry.selectedModel}
                sent={sent}
                showNotice={index === inquiry.history.length - 1 && !inquiry.pending}
              />
            )
          )}
          {inquiry.pending && !inquiry.pendingWeb ? (
            <p className={classes.mine} data-testid="inquiry-asked" ref={revealQuestion}>
              {inquiry.pendingQuestion}
            </p>
          ) : null}
          {inquiry.pending ? (
            <div className={answerClasses.answer} data-testid="inquiry-pending-answer">
              <div className={answerClasses.answerHead}>
                <span className={answerClasses.avatar} aria-hidden="true">
                  <svg
                    aria-hidden="true"
                    fill="none"
                    height="15"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    viewBox="0 0 24 24"
                    width="15"
                  >
                    <path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
                  </svg>
                </span>
                <InquiryActivity
                  isOpen={false}
                  onPendingFocus={view.onPendingFocus}
                  onToggle={() => undefined}
                  onToggleDetail={(stepIndex) => view.onToggleDetail("pending", stepIndex)}
                  openDetail={(stepIndex) => view.isDetailOpen("pending", stepIndex)}
                  pending={{
                    now: view.now,
                    startedAt: view.pendingStartedAt,
                    stepsAt: inquiry.pendingStepsAt,
                  }}
                  sent={sent}
                  steps={inquiry.pendingSteps}
                  summary=""
                />
              </div>
              {inquiry.pendingPartial ? (
                <p className={classes.partial} data-testid="inquiry-pending-partial">
                  {inquiry.pendingPartial}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div
        aria-atomic="true"
        aria-live="polite"
        className={classes.sr}
        data-testid="inquiry-announcer"
        role="status"
      >
        {view.announcement}
      </div>

      <InquiryComposer
        canSend={inquiry.canSend}
        maxLength={INQUIRY_QUESTION_MAX_LENGTH}
        models={inquiry.models}
        onDraftChange={view.onDraftChange}
        onModelChange={view.onModelChange}
        onModelRef={view.onModelSelectRef}
        onQuestionKeyDown={view.onQuestionKeyDown}
        onQuestionRef={view.onQuestionRef}
        onSend={view.onSend}
        onStop={view.onStop}
        pending={inquiry.pending}
        selectedModel={inquiry.selectedModel}
        value={inquiry.draft}
      />
    </section>
  );
}
