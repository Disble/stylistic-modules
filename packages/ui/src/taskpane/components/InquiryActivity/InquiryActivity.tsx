import * as React from "react";
import { mergeClasses } from "@fluentui/react-components";
import { CheckmarkRegular, ChevronRightRegular, DismissRegular } from "@fluentui/react-icons";
import {
  inquiryAttemptSummary,
  inquiryCutStepLabel,
  inquiryDuration,
  inquiryStepDetail,
  inquiryStepLabel,
} from "@stylistic/core";
import type { InquiryStep } from "@stylistic/core";
import { INQUIRY_ACTIVITY_COPY } from "./InquiryActivity.constants";
import {
  finishedStepText,
  runningStepDuration,
  waitingStep,
} from "./InquiryActivity.helpers";
import { useInquiryActivity } from "./InquiryActivity.hooks";
import type { InquiryActivityProps } from "./InquiryActivity.types";

/** Renders the steps of one answer beside its avatar, either running, interrupted or folded into a summary. */
export function InquiryActivity({
  steps,
  sent,
  summary,
  isOpen,
  openDetail,
  onToggle,
  onToggleDetail,
  onPendingFocus,
  summaryRef,
  pending,
  attempt,
}: InquiryActivityProps): React.JSX.Element {
  const classes = useInquiryActivity();

  const renderStepLine = (
    step: InquiryStep,
    index: number,
    cut: boolean
  ): React.JSX.Element => {
    const detailPairs = inquiryStepDetail(step, sent);
    const hasDetail = detailPairs.length > 0;
    const isDetailOpen = hasDetail && openDetail(index);
    const chevronClass = isDetailOpen
      ? mergeClasses(classes.chevron, classes.chevronOpen)
      : classes.chevron;
    const content = cut ? (
      <>
        <DismissRegular className={classes.dismiss} aria-hidden="true" />
        <span>{inquiryCutStepLabel(step)}</span>
        {hasDetail ? <ChevronRightRegular className={chevronClass} aria-hidden="true" /> : null}
      </>
    ) : (
      <>
        <CheckmarkRegular className={classes.check} aria-hidden="true" />
        <span>{finishedStepText(step)}</span>
        {hasDetail ? <ChevronRightRegular className={chevronClass} aria-hidden="true" /> : null}
      </>
    );
    const line = hasDetail ? (
      <button
        aria-expanded={isDetailOpen}
        className={mergeClasses(classes.stepLine, classes.clickable)}
        data-outcome={step.state}
        data-testid="inquiry-activity-line"
        key={`step-${index}`}
        onClick={() => onToggleDetail(index)}
        type="button"
      >
        {content}
      </button>
    ) : (
      <div
        className={classes.stepLine}
        data-outcome={step.state}
        data-testid="inquiry-activity-line"
        key={`step-${index}`}
      >
        {content}
      </div>
    );
    return (
      <React.Fragment key={`step-group-${index}`}>
        {line}
        {isDetailOpen ? (
          <dl className={classes.stepDetail} data-testid="inquiry-step-detail">
            {detailPairs.map((pair, pairIndex) => (
              <div key={`pair-${pairIndex}`}>
                <dt className={classes.detailTerm}>{pair.label}</dt>
                <dd className={classes.detailValue}>{pair.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </React.Fragment>
    );
  };

  if (attempt) {
    const attemptSummary = inquiryAttemptSummary(attempt);
    const lines: React.JSX.Element[] = [];
    for (let index = 0; index < attempt.steps.length; index += 1) {
      const step = attempt.steps[index];
      if (step) lines.push(renderStepLine(step, index, step.state === "running"));
    }
    if (attempt.steps.length === 0) {
      return (
        <div className={classes.activity} data-testid="inquiry-activity-attempt">
          <div
            className={mergeClasses(classes.stepLine, classes.plainSummary)}
            data-testid="inquiry-attempt-summary"
          >
            <DismissRegular className={classes.dismiss} aria-hidden="true" />
            <span>{attemptSummary}</span>
          </div>
        </div>
      );
    }
    return (
      <div className={classes.activity} data-testid="inquiry-activity-attempt">
        <button
          aria-expanded={isOpen}
          className={mergeClasses(classes.stepLine, classes.summary)}
          data-testid="inquiry-attempt-toggle"
          onClick={onToggle}
          type="button"
        >
          <DismissRegular className={classes.dismiss} aria-hidden="true" />
          <span>{attemptSummary}</span>
          <ChevronRightRegular
            className={
              isOpen ? mergeClasses(classes.chevron, classes.chevronOpen) : classes.chevron
            }
            aria-hidden="true"
          />
        </button>
        {isOpen ? (
          <div className={mergeClasses(classes.steps, classes.stepsIndented)}>{lines}</div>
        ) : null}
      </div>
    );
  }

  const isPending = pending !== undefined;
  const visibleSteps: readonly InquiryStep[] =
    isPending && steps.length === 0 ? [waitingStep()] : steps;

  const renderLines = (indented: boolean): React.JSX.Element => {
    const lines: React.JSX.Element[] = [];
    for (let index = 0; index < visibleSteps.length; index += 1) {
      const step = visibleSteps[index];
      if (!step) {
        continue;
      }
      if (isPending && step.state === "running" && pending) {
        const elapsed = runningStepDuration(step, pending.now, pending.stepsAt, pending.startedAt);
        lines.push(
          <div
            className={mergeClasses(classes.stepLine, classes.live)}
            data-testid="inquiry-live-step"
            key={`step-${index}`}
          >
            <span className={classes.liveDot} aria-hidden="true" />
            <span className={classes.liveLabel}>{inquiryStepLabel(step)}</span>
            <span aria-hidden="true" className={classes.elapsed}>
              {inquiryDuration(elapsed)}
            </span>
          </div>
        );
        continue;
      }
      lines.push(renderStepLine(step, index, false));
    }
    return (
      <div
        aria-label={isPending ? INQUIRY_ACTIVITY_COPY.title : undefined}
        className={indented ? mergeClasses(classes.steps, classes.stepsIndented) : classes.steps}
      >
        {lines}
      </div>
    );
  };

  if (isPending) {
    return (
      <div
        className={classes.activity}
        data-testid="inquiry-activity-pending"
        onFocus={onPendingFocus}
      >
        {renderLines(false)}
      </div>
    );
  }

  return (
    <div className={classes.activity} data-testid="inquiry-activity">
      <button
        aria-expanded={isOpen}
        className={mergeClasses(classes.stepLine, classes.summary)}
        data-testid="inquiry-activity-toggle"
        onClick={onToggle}
        ref={summaryRef}
        type="button"
      >
        <CheckmarkRegular className={classes.check} aria-hidden="true" />
        <span>{summary}</span>
        <ChevronRightRegular
          className={
            isOpen ? mergeClasses(classes.chevron, classes.chevronOpen) : classes.chevron
          }
          aria-hidden="true"
        />
      </button>
      {isOpen ? renderLines(true) : null}
    </div>
  );
}
