import * as React from "react";
import { Button } from "@fluentui/react-components";
import { splitCitations } from "@stylistic/core";
import { citationLabel, keyAnswerParts } from "./InquiryAnswer.helpers";
import { useInquiryAnswer } from "./InquiryAnswer.hooks";
import type { InquiryAnswerProps } from "./InquiryAnswer.types";

/** Renders one turn's answer with its emphasis, and a button for each citation it names. */
export function InquiryAnswer({
  answer,
  sources,
  onOpenCitation,
}: InquiryAnswerProps): React.JSX.Element {
  const classes = useInquiryAnswer();
  const parts = keyAnswerParts(splitCitations(answer, sources));

  return (
    <p className={classes.answer} data-testid="inquiry-answer">
      {parts.map((part) => {
        const content =
          part.type === "citation" ? (
            <Button
              appearance="subtle"
              aria-label={citationLabel(part.number, part.source.title)}
              className={classes.citation}
              data-testid="inquiry-citation"
              onClick={() => onOpenCitation(part.number)}
              type="button"
            >
              [{part.number}]
            </Button>
          ) : (
            part.text
          );
        return (
          <React.Fragment key={part.key}>
            {part.strong ? (
              <strong>{part.emphasized ? <em>{content}</em> : content}</strong>
            ) : part.emphasized ? (
              <em>{content}</em>
            ) : (
              content
            )}
          </React.Fragment>
        );
      })}
    </p>
  );
}
