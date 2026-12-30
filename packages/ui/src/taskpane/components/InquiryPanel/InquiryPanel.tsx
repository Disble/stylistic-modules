import * as React from "react";
import { ArrowLeftRegular, GlobeRegular } from "@fluentui/react-icons";
import { InquiryActivity } from "../InquiryActivity";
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
  const questionValue = inquiry.pending && !inquiry.pendingWeb ? "" : inquiry.draft;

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
        role="log"
        tabIndex={0}
      >
        <div className={classes.log}>
          {inquiry.turns.map((turn, index) => (
            <InquiryTurn
              alternativeBase={(optionIndex) => view.alternativeBase(turn.id, optionIndex)}
              card={inquiry.initialCard}
              isActivityOpen={view.isActivityOpen(turn.id)}
              isAlternativeOpen={(optionIndex) => view.isAlternativeOpen(turn.id, optionIndex)}
              isDetailOpen={(stepIndex) => view.isDetailOpen(turn.id, stepIndex)}
              isSourcesOpen={view.isSourcesOpen(turn.id)}
              key={turn.id}
              onCitationRef={(number, citationKey, element) =>
                view.onCitationRef(turn.id, number, citationKey, element)
              }
              onOpenCitation={(number, citationKey) =>
                view.onOpenCitation(turn.id, number, citationKey)
              }
              onOpenOriginal={view.onOpenOriginal}
              onReturnToPassage={(number) => view.onReturnToPassage(turn.id, number)}
              onSelectAlternativeBase={(optionIndex, base) =>
                view.onSelectAlternativeBase(turn.id, optionIndex, base)
              }
              onToggleActivity={() => view.onToggleActivity(turn.id)}
              onSummaryRef={view.onSummaryRef}
              onToggleAlternative={(optionIndex) => view.onToggleAlternative(turn.id, optionIndex)}
              onToggleDetail={(stepIndex) => view.onToggleDetail(turn.id, stepIndex)}
              onToggleSources={() => view.onToggleSources(turn.id)}
              onUseAlternative={view.canUseAlternative ? view.onUseAlternative : undefined}
              permission={index === inquiry.turns.length - 1 ? permission : undefined}
              selectedCitationKey={selectedCitationKey(selection, turn.id)}
              selectedSource={selectedSourceNumber(selection, turn.id)}
              selectionFocus={selection?.focus}
              sent={sent}
              turn={turn}
            />
          ))}
          {inquiry.pending && !inquiry.pendingWeb ? (
            <p className={classes.mine} data-testid="inquiry-asked" ref={revealQuestion}>
              {inquiry.draft.trim()}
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
        error={inquiry.error}
        maxLength={INQUIRY_QUESTION_MAX_LENGTH}
        models={inquiry.models}
        onDraftChange={view.onDraftChange}
        onModelChange={view.onModelChange}
        onQuestionKeyDown={view.onQuestionKeyDown}
        onQuestionRef={view.onQuestionRef}
        onSend={view.onSend}
        readOnly={inquiry.pending}
        selectedModel={inquiry.selectedModel}
        value={questionValue}
      />
    </section>
  );
}
