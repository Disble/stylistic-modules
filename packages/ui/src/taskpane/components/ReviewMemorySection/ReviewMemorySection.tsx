import * as React from "react";
import { Button, Spinner } from "@fluentui/react-components";
import { REVIEW_MEMORY_COPY } from "@stylistic/design";
import { REVIEW_MEMORY_CHECKING_LABEL } from "./ReviewMemorySection.constants";
import { useReviewMemorySection } from "./ReviewMemorySection.hooks";
import type { ReviewMemorySectionProps } from "./ReviewMemorySection.types";

/**
 * Renders the Settings action that removes the document's review memory.
 *
 * It is an immediate action, not part of the draft-and-save form: the button
 * asks whether suggestions are pending, then shows an inline confirmation
 * before anything is removed. It never touches the result cards on screen.
 */
export function ReviewMemorySection({
  isDisabled,
  onHasPending,
  onClear,
}: ReviewMemorySectionProps): React.JSX.Element {
  const { classes, state, onRequestClear, onConfirm, onCancel } = useReviewMemorySection({
    onHasPending,
    onClear,
  });
  const isChecking = state.step === "checking";
  const isClearing = state.step === "clearing";
  const isBusy = isChecking || isClearing;

  return (
    <div className={classes.root} data-testid="review-memory-section">
      <span className={classes.title}>{REVIEW_MEMORY_COPY.title}</span>
      <span className={classes.description}>{REVIEW_MEMORY_COPY.description}</span>
      {state.step === "confirming" || isClearing ? (
        <div className={classes.confirmation} data-testid="review-memory-confirmation" role="alert">
          <span>{REVIEW_MEMORY_COPY.question}</span>
          {state.hasPending && (
            <span className={classes.warning} data-testid="review-memory-pending-warning">
              {REVIEW_MEMORY_COPY.pending}
            </span>
          )}
          <div className={classes.actions}>
            <Button
              appearance="primary"
              data-testid="review-memory-confirm-button"
              disabled={isDisabled || isBusy}
              icon={
                isClearing ? <Spinner size="tiny" data-testid="review-memory-spinner" /> : undefined
              }
              onClick={onConfirm}
              type="button"
            >
              {isClearing ? REVIEW_MEMORY_COPY.clearing : REVIEW_MEMORY_COPY.confirm}
            </Button>
            <Button
              appearance="secondary"
              data-testid="review-memory-cancel-button"
              disabled={isDisabled || isBusy}
              onClick={onCancel}
              type="button"
            >
              {REVIEW_MEMORY_COPY.cancel}
            </Button>
          </div>
        </div>
      ) : (
        <Button
          appearance="secondary"
          className={classes.button}
          data-testid="review-memory-clear-button"
          disabled={isDisabled || isBusy}
          icon={
            isChecking ? <Spinner size="tiny" data-testid="review-memory-spinner" /> : undefined
          }
          onClick={onRequestClear}
          type="button"
        >
          {isChecking ? REVIEW_MEMORY_CHECKING_LABEL : REVIEW_MEMORY_COPY.clear}
        </Button>
      )}
      {state.outcome !== "none" && (
        <span className={classes.message} data-testid="review-memory-message" role="status">
          {state.outcome === "success"
            ? REVIEW_MEMORY_COPY.success
            : REVIEW_MEMORY_COPY.failure}
        </span>
      )}
    </div>
  );
}
