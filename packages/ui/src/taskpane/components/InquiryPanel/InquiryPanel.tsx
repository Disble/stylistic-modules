import * as React from "react";
import { Button, Caption1, Field, Spinner, Textarea } from "@fluentui/react-components";
import { ArrowLeftRegular } from "@fluentui/react-icons";
import { InquiryReference } from "../InquiryReference";
import { INQUIRY_PANEL_COPY, INQUIRY_QUESTION_MAX_LENGTH } from "./InquiryPanel.constants";
import { focusOnMount, revealOnMount } from "./InquiryPanel.helpers";
import { useInquiryPanel } from "./InquiryPanel.hooks";

/**
 * Renders the conversation about one pending card over the whole pane: the card
 * as a foldable reference, the exchanges and the question field. Nothing here
 * resolves the card or touches the document.
 */
export function InquiryPanel(): React.JSX.Element | null {
  const view = useInquiryPanel();
  const { classes, inquiry } = view;

  if (!inquiry) {
    return null;
  }

  return (
    <section
      aria-label={INQUIRY_PANEL_COPY.title}
      className={classes.root}
      data-testid="inquiry-panel"
      onKeyDown={view.onPanelKeyDown}
    >
      <header className={classes.header}>
        <Button
          appearance="subtle"
          aria-label={INQUIRY_PANEL_COPY.back}
          icon={<ArrowLeftRegular aria-hidden="true" />}
          onClick={view.onBack}
          type="button"
        />
        <h1 className={classes.title}>{INQUIRY_PANEL_COPY.title}</h1>
      </header>

      <InquiryReference
        card={inquiry.card}
        isOpen={view.isReferenceOpen}
        onToggle={view.onToggleReference}
      />

      <div
        aria-label={INQUIRY_PANEL_COPY.conversation}
        className={classes.conversation}
        role="log"
        tabIndex={0}
      >
        {inquiry.turns.length === 0 && !inquiry.pending ? (
          <p className={classes.hint}>{INQUIRY_PANEL_COPY.empty}</p>
        ) : null}
        {inquiry.turns.map((turn) => (
          <div
            className={classes.exchange}
            data-testid="inquiry-exchange"
            key={turn.id}
            ref={revealOnMount}
          >
            <p className={classes.question} data-testid="inquiry-asked">
              {turn.question}
            </p>
            <p className={classes.answer} data-testid="inquiry-answer">
              {turn.answer}
            </p>
          </div>
        ))}
        {inquiry.pending ? (
          <div className={classes.exchange} data-testid="inquiry-waiting" ref={revealOnMount}>
            <p className={classes.question} data-testid="inquiry-asked">
              {inquiry.draft.trim()}
            </p>
            <Spinner label={INQUIRY_PANEL_COPY.waiting} labelPosition="after" size="extra-tiny" />
          </div>
        ) : null}
      </div>

      <div className={classes.composer}>
        {inquiry.error ? (
          <Caption1 className={classes.error} data-testid="inquiry-error" role="alert">
            {inquiry.error}
          </Caption1>
        ) : null}
        <Field label={INQUIRY_PANEL_COPY.question}>
          <Textarea
            data-testid="inquiry-question"
            maxLength={INQUIRY_QUESTION_MAX_LENGTH}
            onChange={(_event, data) => view.onDraftChange(data.value)}
            onKeyDown={view.onQuestionKeyDown}
            // Read-only instead of disabled, so the keyboard stays in the panel while the hub answers.
            readOnly={inquiry.pending}
            ref={focusOnMount}
            value={inquiry.pending ? "" : inquiry.draft}
          />
        </Field>
        <Button
          appearance="primary"
          className={classes.send}
          data-testid="inquiry-send"
          disabledFocusable={!inquiry.canSend}
          onClick={view.onSend}
          type="button"
        >
          {INQUIRY_PANEL_COPY.send}
        </Button>
      </div>
    </section>
  );
}
