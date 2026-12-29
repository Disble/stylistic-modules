import * as React from "react";
import { Button } from "@fluentui/react-components";
import { ChevronDownRegular, ChevronUpRegular } from "@fluentui/react-icons";
import { INQUIRY_REFERENCE_COPY } from "./InquiryReference.constants";
import { buildInquiryReferenceRows } from "./InquiryReference.helpers";
import { useInquiryReference } from "./InquiryReference.hooks";
import type { InquiryReferenceProps } from "./InquiryReference.types";

/** Renders the card an inquiry is about: whole when open, its two texts on one line each when folded. */
export function InquiryReference({
  card,
  isOpen,
  onToggle,
}: InquiryReferenceProps): React.JSX.Element {
  const classes = useInquiryReference(isOpen);
  const rows = buildInquiryReferenceRows(card);
  const Chevron = isOpen ? ChevronUpRegular : ChevronDownRegular;

  return (
    <section className={classes.root} data-testid="inquiry-reference">
      <Button
        appearance="transparent"
        aria-expanded={isOpen}
        className={classes.toggle}
        icon={<Chevron aria-hidden="true" />}
        iconPosition="after"
        onClick={onToggle}
        type="button"
      >
        {INQUIRY_REFERENCE_COPY.title}
      </Button>
      <dl className={classes.rows}>
        {(isOpen ? rows : rows.slice(0, 2)).map((row) => (
          <div key={row.label}>
            <dt className={classes.label}>{row.label}</dt>
            <dd className={classes.text}>{row.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
