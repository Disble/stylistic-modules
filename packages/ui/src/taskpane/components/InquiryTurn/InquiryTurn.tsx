import * as React from "react";
import { DismissRegular } from "@fluentui/react-icons";
import { INQUIRY_CONTINUITY_COPY, inquiryStepsSummary } from "@stylistic/core";
import { InquiryActivity } from "../InquiryActivity";
import { InquiryAlternatives } from "../InquiryAlternatives";
import { InquiryAnswer } from "../InquiryAnswer";
import { useInquiryAnswer } from "../InquiryAnswer/InquiryAnswer.hooks";
import { InquirySources } from "../InquirySources";
import { INQUIRY_TURN_COPY } from "./InquiryTurn.constants";
import { revealQuestion } from "./InquiryTurn.helpers";
import { useInquiryTurn } from "./InquiryTurn.hooks";
import type { InquiryTurnProps } from "./InquiryTurn.types";

/** Renders one exchange of the conversation with its answer, activity, sources and permission. */
export function InquiryTurn({
  turn,
  sent,
  card,
  isAlternativeOpen,
  alternativeBase,
  onToggleAlternative,
  onSelectAlternativeBase,
  onUseAlternative,
  isSourcesOpen,
  isActivityOpen,
  isDetailOpen,
  selectedCitationKey,
  selectedSource,
  selectionFocus,
  permission,
  onOpenCitation,
  onCitationRef,
  onOpenOriginal,
  onReturnToPassage,
  onToggleActivity,
  onToggleDetail,
  onToggleSources,
  onSummaryRef,
}: InquiryTurnProps): React.JSX.Element {
  const classes = useInquiryTurn();
  const answerClasses = useInquiryAnswer();

  return (
    <>
      {turn.webDeclined ? null : turn.webAllowed ? (
        <p className={classes.allowed} data-testid="inquiry-web-allowed" ref={revealQuestion}>
          {INQUIRY_TURN_COPY.webAllowed}
        </p>
      ) : (
        <p className={classes.question} data-testid="inquiry-asked" ref={revealQuestion}>
          {turn.question}
        </p>
      )}
      <div className={answerClasses.answer} data-testid="inquiry-answer">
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
          {turn.webDeclined ? (
            <div className={answerClasses.declinedLine} data-testid="inquiry-web-declined">
              <DismissRegular className={answerClasses.declinedIcon} aria-hidden="true" />
              <span>{INQUIRY_CONTINUITY_COPY.webDeclinedActivity}</span>
            </div>
          ) : turn.steps.length > 0 ? (
            <InquiryActivity
              isOpen={isActivityOpen}
              onToggle={onToggleActivity}
              onToggleDetail={onToggleDetail}
              openDetail={isDetailOpen}
              sent={sent}
              steps={turn.steps}
              summary={inquiryStepsSummary(turn.steps, turn.sources, turn.elapsedMs)}
              summaryRef={onSummaryRef}
            />
          ) : null}
        </div>
        <InquiryAnswer
          answer={turn.answer}
          onCitationRef={onCitationRef}
          onOpenCitation={onOpenCitation}
          selectedCitationKey={selectedCitationKey}
          sources={turn.sources}
        />
        {turn.alternatives ? (
          <InquiryAlternatives
            alternatives={turn.alternatives}
            baseOf={alternativeBase}
            card={card}
            isOpen={isAlternativeOpen}
            onSelectBase={onSelectAlternativeBase}
            onToggle={onToggleAlternative}
            onUse={onUseAlternative}
          />
        ) : null}
        {turn.sources.length > 0 ? (
          <InquirySources
            isOpen={isSourcesOpen}
            onOpenOriginal={onOpenOriginal}
            onReturnToPassage={onReturnToPassage}
            onToggle={onToggleSources}
            selected={selectedSource}
            selectionFocus={selectionFocus}
            sources={turn.sources}
            turnId={turn.id}
          />
        ) : null}
        {permission}
        {turn.webSkipped ? (
          <p className={classes.skipped} data-testid="inquiry-web-skipped">
            {INQUIRY_CONTINUITY_COPY.webSkippedLine}
          </p>
        ) : null}
      </div>
    </>
  );
}
