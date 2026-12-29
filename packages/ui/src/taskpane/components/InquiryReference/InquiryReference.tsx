import * as React from "react";
import { Button } from "@fluentui/react-components";
import { ChevronDownRegular, ChevronUpRegular } from "@fluentui/react-icons";
import { buildSeverityAriaLabel } from "@stylistic/design";
import { getSeverityLabel } from "../ResultSuggestionCard/ResultSuggestionCard.helpers";
import { INQUIRY_REFERENCE_COPY } from "./InquiryReference.constants";
import { buildInquiryReferenceTexts } from "./InquiryReference.helpers";
import { useInquiryReference } from "./InquiryReference.hooks";
import type { InquiryReferenceProps } from "./InquiryReference.types";

/** Renders the card an inquiry is about: whole when open, its two texts on one line each when folded. */
export function InquiryReference({
  card,
  isOpen,
  onToggle,
}: InquiryReferenceProps): React.JSX.Element {
  const classes = useInquiryReference(card, isOpen);
  const { original, proposal, justification, isComment } = buildInquiryReferenceTexts(card);
  const Chevron = isOpen ? ChevronUpRegular : ChevronDownRegular;
  const severityLabel = card.severity ? getSeverityLabel(card.severity) : "";

  return (
    <section
      aria-label={INQUIRY_REFERENCE_COPY.title}
      className={classes.root}
      data-testid="inquiry-reference"
    >
      <Button
        appearance="transparent"
        aria-controls={isOpen ? "inquiry-detail" : undefined}
        aria-expanded={isOpen}
        className={classes.toggle}
        icon={<Chevron aria-hidden="true" />}
        iconPosition="after"
        onClick={onToggle}
        type="button"
      >
        {isOpen ? (
          <span className={classes.title}>{INQUIRY_REFERENCE_COPY.title}</span>
        ) : (
          <span className={classes.short}>
            <span className={classes.srOnly}>
              {`${INQUIRY_REFERENCE_COPY.title}. ${INQUIRY_REFERENCE_COPY.original}: `}
            </span>
            <span className={`${classes.original} ${classes.foldedLine}`}>{original}</span>
            {proposal === undefined ? null : (
              <>
                <span className={classes.srOnly}>
                  {`. ${INQUIRY_REFERENCE_COPY.proposal}: `}
                </span>
                <span className={`${classes.proposal} ${classes.foldedLine}`}>{proposal}</span>
              </>
            )}
          </span>
        )}
      </Button>
      {isOpen ? (
        <div className={classes.detail} id="inquiry-detail">
          <div className={classes.badgeRow}>
            <span className={classes.categoryPill} data-testid="card-category-pill">
              {card.category}
            </span>
            {card.severity ? (
              <span
                aria-label={buildSeverityAriaLabel(severityLabel)}
                className={classes.severityIndicator}
                data-testid="card-severity-indicator"
              >
                <span className={classes.severityDot} aria-hidden="true" />
                <span className={classes.severityLabel}>{severityLabel}</span>
              </span>
            ) : null}
          </div>
          <div className={classes.lines}>
            <p className={classes.original}>
              <span className={classes.srOnly}>{`${INQUIRY_REFERENCE_COPY.original}: `}</span>
              {original}
            </p>
            {proposal === undefined ? null : (
              <p className={classes.proposal}>
                <span className={classes.srOnly}>{`${INQUIRY_REFERENCE_COPY.proposal}: `}</span>
                {proposal}
              </p>
            )}
            <p className={classes.justification}>
              {isComment ? (
                <span className={classes.srOnly}>{`${INQUIRY_REFERENCE_COPY.comment}: `}</span>
              ) : null}
              {justification}
            </p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
