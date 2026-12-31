import * as React from "react";
import { mergeClasses } from "@fluentui/react-components";
import {
  ArrowClockwiseRegular,
  StopFilled,
  WarningRegular,
} from "@fluentui/react-icons";
import {
  INQUIRY_CONTINUITY_COPY,
  inquiryNotice,
  inquiryTitleLine,
} from "@stylistic/core";
import { InquiryActivity } from "../InquiryActivity";
import { useInquiryAnswer } from "../InquiryAnswer/InquiryAnswer.hooks";
import { INQUIRY_TURN_COPY } from "../InquiryTurn/InquiryTurn.constants";
import { revealQuestion } from "../InquiryTurn/InquiryTurn.helpers";
import { INQUIRY_ATTEMPT_TEST_IDS } from "./InquiryAttempt.constants";
import { useInquiryAttempt } from "./InquiryAttempt.hooks";
import type { InquiryAttemptProps } from "./InquiryAttempt.types";

/** Renders one interrupted attempt under its question, with its partial text and its notice. */
export function InquiryAttempt({
  attempt,
  sent,
  selectedModel,
  models,
  showNotice,
  isActivityOpen,
  isDetailOpen,
  onToggleActivity,
  onToggleDetail,
  onRetry,
  onChangeModel,
  retryRef,
}: InquiryAttemptProps): React.JSX.Element {
  const classes = useInquiryAttempt();
  const answerClasses = useInquiryAnswer();
  const notice = inquiryNotice(attempt.failure, selectedModel, models);
  const stopped = notice.kind === "stopped";

  return (
    <>
      {attempt.webAllowed ? (
        <p className={classes.allowed} data-testid="inquiry-web-allowed" ref={revealQuestion}>
          {INQUIRY_TURN_COPY.webAllowed}
        </p>
      ) : (
        <p className={classes.question} data-testid="inquiry-asked" ref={revealQuestion}>
          {attempt.question}
        </p>
      )}
      <div
        className={answerClasses.answer}
        data-testid={INQUIRY_ATTEMPT_TEST_IDS.root}
      >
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
            attempt={attempt}
            isOpen={isActivityOpen}
            onToggle={onToggleActivity}
            onToggleDetail={onToggleDetail}
            openDetail={isDetailOpen}
            sent={sent}
            summary=""
            steps={attempt.steps}
          />
        </div>
        {attempt.partial ? (
          <div className={classes.partial} data-testid={INQUIRY_ATTEMPT_TEST_IDS.partial}>
            <span className={classes.partialMark}>
              {INQUIRY_CONTINUITY_COPY.incompleteMark}
            </span>
            <span>{attempt.partial}</span>
          </div>
        ) : null}
        {showNotice ? (
          <div
            className={mergeClasses(classes.notice, stopped ? classes.noticeStopped : undefined)}
            data-kind={attempt.failure.kind}
            data-testid={INQUIRY_ATTEMPT_TEST_IDS.notice}
          >
            <div className={classes.noticeTitle}>
              {stopped ? (
                <StopFilled className={classes.noticeIconStopped} aria-hidden="true" />
              ) : (
                <WarningRegular className={classes.noticeIconWarning} aria-hidden="true" />
              )}
              <span>{notice.title}</span>
            </div>
            {notice.help ? <p className={classes.noticeHelp}>{notice.help}</p> : null}
            <div className={classes.noticeActions}>
              {notice.actions.map((action) =>
                action.id === "change-model" ? (
                  <button
                    className={mergeClasses(
                      classes.noticeButton,
                      action.primary ? classes.noticePrimary : undefined
                    )}
                    data-testid={INQUIRY_ATTEMPT_TEST_IDS.changeModel}
                    key={action.id}
                    onClick={onChangeModel}
                    type="button"
                  >
                    {action.label}
                  </button>
                ) : (
                  <button
                    className={mergeClasses(
                      classes.noticeButton,
                      action.primary ? classes.noticePrimary : undefined
                    )}
                    data-testid={INQUIRY_ATTEMPT_TEST_IDS.retry}
                    key={action.id}
                    onClick={onRetry}
                    ref={retryRef}
                    type="button"
                  >
                    <ArrowClockwiseRegular className={classes.retryIcon} aria-hidden="true" />
                    {action.label}
                  </button>
                )
              )}
            </div>
          </div>
        ) : (
          <p className={classes.small} data-testid={INQUIRY_ATTEMPT_TEST_IDS.titleLine}>
            {inquiryTitleLine(notice.title)}
          </p>
        )}
      </div>
    </>
  );
}
