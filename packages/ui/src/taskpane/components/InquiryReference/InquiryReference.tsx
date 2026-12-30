import * as React from "react";
import { mergeClasses } from "@fluentui/react-components";
import { ChevronUpRegular } from "@fluentui/react-icons";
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
  const classes = useInquiryReference(card);
  const { original, proposal, justification, isComment } = buildInquiryReferenceTexts(card);
  const severityLabel = card.severity ? getSeverityLabel(card.severity) : "";
  const iconClass = isOpen
    ? classes.toggleIcon
    : mergeClasses(classes.toggleIcon, classes.toggleIconClosed);

  return (
    <section
      aria-label={INQUIRY_REFERENCE_COPY.title}
      className={classes.root}
      data-testid="inquiry-reference"
    >
      <button
        aria-controls={isOpen ? "inquiry-detail" : undefined}
        aria-expanded={isOpen}
        className={classes.toggle}
        onClick={onToggle}
        type="button"
      >
        {isOpen ? (
          <h2 className={classes.title}>{INQUIRY_REFERENCE_COPY.title}</h2>
        ) : (
          <span className={classes.short}>
            <span className={classes.srOnly}>
              {`${INQUIRY_REFERENCE_COPY.title}. ${INQUIRY_REFERENCE_COPY.original}: `}
            </span>
            <span className={mergeClasses(classes.original, classes.foldedLine)}>{original}</span>
            {proposal === undefined ? null : (
              <>
                <span className={classes.srOnly}>
                  {`. ${INQUIRY_REFERENCE_COPY.proposal}: `}
                </span>
                <span className={mergeClasses(classes.proposal, classes.foldedLine)}>{proposal}</span>
              </>
            )}
          </span>
        )}
        <ChevronUpRegular aria-hidden="true" className={iconClass} />
      </button>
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
          <div className={classes.group}>
            <p className={classes.fieldLabel}>{INQUIRY_REFERENCE_COPY.original}</p>
            <p className={classes.original}>{original}</p>
          </div>
          {proposal === undefined ? null : (
            <div className={classes.group}>
              <p className={classes.fieldLabel}>{INQUIRY_REFERENCE_COPY.proposal}</p>
              <p className={classes.proposal}>{proposal}</p>
            </div>
          )}
          <p className={classes.justification}>
            {isComment ? (
              <span className={classes.srOnly}>{`${INQUIRY_REFERENCE_COPY.comment}: `}</span>
            ) : null}
            {justification}
          </p>
        </div>
      ) : null}
    </section>
  );
}
