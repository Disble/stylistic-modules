import * as React from "react";
import { Button } from "@fluentui/react-components";
import { splitCitations } from "@stylistic/core";
import { citationLabel, keyAnswerParts } from "./InquiryAnswer.helpers";
import { useInquiryAnswer } from "./InquiryAnswer.hooks";
import type { InquiryAnswerProps } from "./InquiryAnswer.types";

/** Renders one turn's answer as plain text, with a button for each citation it names. */
export function InquiryAnswer({
  answer,
  sources,
  onOpenCitation,
}: InquiryAnswerProps): React.JSX.Element {
  const classes = useInquiryAnswer();
  const parts = keyAnswerParts(splitCitations(answer, sources));
  const hasCitation = parts.some((part) => part.type === "citation");

  return (
    <p className={classes.answer} data-testid="inquiry-answer">
      {hasCitation
        ? parts.map((part) =>
            part.type === "citation" ? (
              <Button
                appearance="subtle"
                aria-label={citationLabel(part.number, part.source.title)}
                className={classes.citation}
                data-testid="inquiry-citation"
                key={part.key}
                onClick={() => onOpenCitation(part.number)}
                type="button"
              >
                [{part.number}]
              </Button>
            ) : (
              <React.Fragment key={part.key}>{part.text}</React.Fragment>
            )
          )
        : answer}
    </p>
  );
}
