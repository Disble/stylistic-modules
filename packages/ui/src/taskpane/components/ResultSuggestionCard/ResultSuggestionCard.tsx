import * as React from "react";
import {
  Badge,
  Body1,
  Body1Strong,
  Body2,
  Button,
  Caption1,
  Caption1Strong,
  Card,
  Spinner,
  Textarea,
} from "@fluentui/react-components";
import {
  ArrowUndoRegular,
  CheckmarkCircleFilled,
  CheckmarkRegular,
  CommentRegular,
  DeleteRegular,
  DismissCircleFilled,
  DismissRegular,
  EditRegular,
  ErrorCircleFilled,
  SearchInfoFilled,
} from "@fluentui/react-icons";
import {
  buildSeverityAriaLabel,
  COMMENT_BADGE_LABEL,
  CONFIRMING_LABEL,
  DISCARD_COPY,
  FEEDBACK_COPY,
  NAVIGATE_ARIA_LABEL,
} from "@stylistic/design";
import { SUGGESTION_UPDATE_COPY } from "../../ResultsPanelStore/ResultsPanelStore.constants";
import { InquiryEntry } from "../InquiryEntry";
import {
  FEEDBACK_HINT,
  STATUS_ICON_LABEL,
  focusedEditButtons,
  focusedFields,
} from "./ResultSuggestionCard.constants";
import {
  canEditProposal,
  getFailedSuggestionCopy,
  getFailureDetail,
} from "./ResultSuggestionCard.helpers";
import type { CardVisualState, ResultSuggestionCardProps } from "./ResultSuggestionCard.types";
import { useResultSuggestionCard } from "./ResultSuggestionCard.hooks";

/** Renders one suggestion card with Fluent UI v9 components. */
export function ResultSuggestionCard({
  card,
  inquiry,
  update,
  onAccept,
  onDiscard,
  onFeedbackCommentChange,
  onNavigate,
  onReject,
  onToggleFeedback,
}: ResultSuggestionCardProps): React.JSX.Element {
  const view = useResultSuggestionCard(card);
  const { classes, isCommentOnly } = view;
  const statusIconLabel = STATUS_ICON_LABEL[view.cardVisualState];
  const statusIconByState: Partial<Record<CardVisualState, React.JSX.Element>> = {
    accepted: <CheckmarkCircleFilled />,
    rejected: <DismissCircleFilled />,
    failed: <ErrorCircleFilled />,
    "not-found": <SearchInfoFilled />,
  };
  const statusIcon = statusIconLabel ? (
    <span
      aria-label={statusIconLabel}
      className={classes.statusIcon}
      data-testid={`card-status-icon-${view.cardVisualState}`}
      role="img"
    >
      {statusIconByState[view.cardVisualState] ?? null}
    </span>
  ) : null;

  const renderFailureContent = (): React.JSX.Element => {
    const failure = card.failure;
    if (failure == null) {
      return <></>;
    }

    const failureDetail = getFailureDetail(failure);

    return (
      <>
        <Caption1Strong className={classes.failureLabel}>
          {getFailedSuggestionCopy(failure)}
        </Caption1Strong>
        <Body2 className={classes.justification}>{card.suggestion.justification}</Body2>
        {failureDetail ? (
          <Caption1 className={classes.failureDetail}>{failureDetail}</Caption1>
        ) : null}
      </>
    );
  };

  const notes = (
    <>
      {card.navigationNote ? (
        <Caption1 className={classes.note}>{card.navigationNote}</Caption1>
      ) : null}
      {card.resolutionNote ? (
        <Caption1 className={classes.note}>{card.resolutionNote}</Caption1>
      ) : null}
    </>
  );

  const confirming =
    card.isResolving && card.hideActions ? (
      <div className={classes.footer} data-testid="card-confirming">
        <Spinner size="extra-tiny" label={CONFIRMING_LABEL} labelPosition="after" />
      </div>
    ) : null;

  const discard = card.isFailed ? (
    <div className={classes.footer}>
      <div className={classes.actions}>
        <Button
          appearance="subtle"
          aria-label={DISCARD_COPY.ariaLabel}
          data-action="discard"
          data-suggestion-id={card.suggestion.id}
          icon={<DeleteRegular aria-hidden="true" />}
          onClick={() => {
            onDiscard(card.suggestion.id);
          }}
          type="button"
        >
          {DISCARD_COPY.label}
        </Button>
      </div>
    </div>
  ) : null;

  const editAllowed = canEditProposal(card, update) && card.editOpen !== true;
  const showInitial =
    card.initialText !== undefined &&
    (card.suggestion.suggestedText ?? "") !== card.initialText;
  const initialShown =
    card.initialText === "" ? SUGGESTION_UPDATE_COPY.removal : card.initialText;
  const problem = card.updateProblem === "failed" ? SUGGESTION_UPDATE_COPY.failed : undefined;
  const draft = card.editText ?? "";
  const blankDraft = draft.trim().length === 0;
  const fieldId = `card-proposal-${card.suggestion.id}`;

  const editButton = editAllowed ? (
    <Button
      appearance="subtle"
      aria-label={SUGGESTION_UPDATE_COPY.editAriaLabel}
      className={classes.moreButton}
      data-action="edit"
      data-suggestion-id={card.suggestion.id}
      disabled={card.isUpdating === true}
      icon={<EditRegular aria-hidden="true" />}
      onClick={() => {
        update?.onEdit(card.suggestion.id);
      }}
      ref={(element: HTMLButtonElement | null) => {
        if (!element) {
          return;
        }
        const token = card.editFocus;
        if (token === undefined || focusedEditButtons.get(element) === token) {
          return;
        }
        focusedEditButtons.set(element, token);
        element.focus();
      }}
      type="button"
    >
      {SUGGESTION_UPDATE_COPY.edit}
    </Button>
  ) : null;

  const changed = showInitial && !card.hideActions && card.editOpen !== true ? (
    <div className={classes.changed} data-testid="card-initial-change">
      <Caption1 className={classes.small} data-testid="card-initial-text">
        {SUGGESTION_UPDATE_COPY.initialPrefix + initialShown}
      </Caption1>
      {canEditProposal(card, update) ? (
        <Button
          appearance="subtle"
          aria-label={SUGGESTION_UPDATE_COPY.restoreAriaLabel}
          className={classes.changedButton}
          data-action="restore-proposal"
          data-testid="card-restore-proposal"
          disabled={card.isUpdating === true}
          icon={<ArrowUndoRegular aria-hidden="true" />}
          onClick={() => {
            void update?.onRestore(card.suggestion.id);
          }}
          type="button"
        >
          {SUGGESTION_UPDATE_COPY.restore}
        </Button>
      ) : null}
    </div>
  ) : null;

  const problemView = problem ? (
    <Caption1
      aria-live="off"
      className={classes.updateError}
      data-testid="card-update-problem"
      role="alert"
    >
      {problem}
    </Caption1>
  ) : null;

  const field = card.editOpen ? (
    <div className={classes.field} data-testid="card-edit-field">
        <label className={classes.fieldLabel} htmlFor={fieldId}>
          {SUGGESTION_UPDATE_COPY.fieldLabel}
        </label>
        <textarea
          className={classes.fieldInput}
          data-testid="card-edit-textarea"
          id={fieldId}
          onChange={(event) => {
            update?.onTextChange(card.suggestion.id, event.target.value);
          }}
          ref={(element: HTMLTextAreaElement | null) => {
            if (!element || focusedFields.has(element)) {
              return;
            }
            focusedFields.add(element);
            element.focus();
            const end = element.value.length;
            element.setSelectionRange(end, end);
          }}
          rows={2}
          value={draft}
        />
        {blankDraft ? (
          <Caption1 className={classes.small} data-testid="card-edit-blank">
            {SUGGESTION_UPDATE_COPY.blank}
          </Caption1>
        ) : null}
        {problemView}
        <div className={classes.editActions}>
        <Button
          appearance="primary"
          className={classes.saveButton}
          data-action="save-proposal"
          data-testid="card-save-proposal"
          disabled={blankDraft || card.isUpdating === true}
          onClick={() => {
            void update?.onSave(card.suggestion.id);
          }}
          type="button"
        >
          {SUGGESTION_UPDATE_COPY.save}
        </Button>
        <Button
          appearance="secondary"
          className={classes.cancelButton}
          data-action="cancel-edit"
          data-testid="card-cancel-edit"
          disabled={card.isUpdating === true}
          onClick={() => {
            update?.onCancel(card.suggestion.id);
          }}
          type="button"
        >
          {SUGGESTION_UPDATE_COPY.cancel}
        </Button>
        </div>
    </div>
  ) : null;

  const actions =
    card.hideActions || card.editOpen ? null : (
      <div className={classes.footer}>
        <div className={classes.actions}>
          <Button
            appearance="primary"
            aria-label={view.acceptAriaLabel}
            data-action="accept"
            data-suggestion-id={card.suggestion.id}
            disabled={card.isResolving || card.isUpdating === true}
            icon={<CheckmarkRegular aria-hidden="true" />}
            onClick={() => {
              void onAccept(card.suggestion.id);
            }}
            type="button"
          >
            {view.acceptLabel}
          </Button>
          <Button
            appearance="secondary"
            aria-label={view.rejectAriaLabel}
            data-action="reject"
            data-suggestion-id={card.suggestion.id}
            disabled={card.isResolving || card.isUpdating === true}
            icon={<DismissRegular aria-hidden="true" />}
            onClick={() => {
              void onReject(card.suggestion.id);
            }}
            type="button"
          >
            {view.rejectLabel}
          </Button>
          <Button
            appearance="subtle"
            aria-expanded={card.feedbackOpen}
            aria-label={view.feedbackToggleAriaLabel}
            data-testid="card-feedback-toggle"
            disabled={card.isUpdating === true}
            icon={<CommentRegular aria-hidden="true" />}
            onClick={() => {
              onToggleFeedback(card.suggestion.id);
            }}
            type="button"
          />
        </div>

        {card.feedbackOpen ? (
          <>
            <Textarea
              aria-label={FEEDBACK_COPY.ariaLabel}
              className={classes.feedbackTextarea}
              data-testid="card-feedback-textarea"
              onChange={(_event, data) => {
                onFeedbackCommentChange(card.suggestion.id, data.value);
              }}
              placeholder={FEEDBACK_COPY.placeholder}
              resize="vertical"
              value={card.feedbackComment}
            />
            <Caption1 className={classes.small} data-testid="card-feedback-note">
              {FEEDBACK_HINT}
            </Caption1>
          </>
        ) : null}

        {problemView}

        {editButton || inquiry ? (
          <div className={classes.more}>
            {editButton}
            {inquiry ? <InquiryEntry cardId={card.suggestion.id} {...inquiry} /> : null}
          </div>
        ) : null}
      </div>
    );

  const body = card.failure ? null : (
    <div className={classes.body}>
      {view.showDiff ? (
        <button
          type="button"
          className={classes.clickableArea}
          aria-label={NAVIGATE_ARIA_LABEL}
          onClick={() => {
            void onNavigate(card.suggestion.id);
          }}
        >
          <div className={classes.diff} data-testid="card-diff">
            <Body1 className={classes.original}>{card.suggestion.anchor}</Body1>
            {card.editOpen ? null : (
              <Body1Strong className={classes.suggested}>
                {card.suggestion.suggestedText ?? ""}
              </Body1Strong>
            )}
          </div>
        </button>
      ) : (
        <button
          type="button"
          className={classes.clickableArea}
          aria-label={NAVIGATE_ARIA_LABEL}
          onClick={() => {
            void onNavigate(card.suggestion.id);
          }}
        >
          <Body2 className={classes.justification}>{card.suggestion.justification}</Body2>
        </button>
      )}
      {card.editOpen ? field : changed}
      {view.showDiff ? (
        <Body2 className={classes.justification}>{card.suggestion.justification}</Body2>
      ) : null}
    </div>
  );

  return (
    <li
      className={classes.root}
      data-card-state={view.cardVisualState}
      data-category-accent={view.categoryAccent}
      data-severity={card.suggestion.severity}
      data-suggestion-id={card.suggestion.id}
    >
      <Card className={classes.card}>
        <span className={classes.stateStripe} aria-hidden="true" />

        <div className={classes.badgeRow}>
          <span className={classes.categoryPill} data-testid="card-category-pill">
            {card.suggestion.category}
          </span>
          {view.showSeverity ? (
            <span
              aria-label={buildSeverityAriaLabel(view.severityLabel)}
              className={classes.severityIndicator}
              data-testid="card-severity-indicator"
            >
              <span className={classes.severityDot} aria-hidden="true" />
              <span className={classes.severityLabel}>{view.severityLabel}</span>
            </span>
          ) : null}
          {isCommentOnly ? (
            <Badge
              appearance="ghost"
              color="informative"
              data-testid="card-comment-badge"
              icon={<CommentRegular aria-hidden="true" />}
            >
              {COMMENT_BADGE_LABEL}
            </Badge>
          ) : null}
          {statusIcon}
        </div>

        {card.failure ? renderFailureContent() : body}

        {card.editOpen ? null : notes}
        {confirming}
        {actions}
        {discard}
      </Card>
      <span
        aria-live="polite"
        className={classes.sr}
        data-testid="card-announcement"
        role="status"
      >
        {card.updateAnnouncement ?? ""}
      </span>
    </li>
  );
}
