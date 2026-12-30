import * as React from "react";
import { mergeClasses } from "@fluentui/react-components";
import { splitCitations } from "@stylistic/core";
import {
  citationLabel,
  keyAnswerParts,
  splitAnswerParagraphs,
  splitClaimBeforeCitation,
} from "./InquiryAnswer.helpers";
import { useInquiryAnswer } from "./InquiryAnswer.hooks";
import type {
  AnswerTextPart,
  InquiryAnswerProps,
  KeyedAnswerPart,
} from "./InquiryAnswer.types";

/** Renders one turn's answer as paragraphs, marking the passage and citation that were chosen. */
export function InquiryAnswer({
  answer,
  sources,
  selectedCitationKey,
  onOpenCitation,
  onCitationRef,
}: InquiryAnswerProps): React.JSX.Element {
  const classes = useInquiryAnswer();
  const parts = keyAnswerParts(splitCitations(answer, sources));
  const paragraphs = splitAnswerParagraphs(parts);

  const renderTextPart = (part: KeyedAnswerPart): React.JSX.Element => {
    if (part.type === "citation") {
      return <React.Fragment key={part.key} />;
    }
    let content: React.ReactNode = part.text;
    if (part.emphasized) {
      content = <em>{content}</em>;
    }
    if (part.strong) {
      content = <strong>{content}</strong>;
    }
    return <React.Fragment key={part.key}>{content}</React.Fragment>;
  };

  const renderCitation = (
    part: Extract<KeyedAnswerPart, { type: "citation" }>,
    paragraphIndex: number
  ): React.JSX.Element => {
    const selected = selectedCitationKey === part.key;
    let content: React.ReactNode = (
      <button
        aria-current={selected ? "true" : undefined}
        aria-label={citationLabel(part.number, part.source.title)}
        className={
          selected
            ? mergeClasses(classes.citation, classes.citationSelected)
            : mergeClasses(classes.citation, classes.citationHover)
        }
        data-testid="inquiry-citation"
        onClick={() => onOpenCitation(part.number, part.key)}
        ref={(element) => onCitationRef(part.number, part.key, element)}
        type="button"
      >
        [{part.number}]
      </button>
    );
    if (part.emphasized) {
      content = <em>{content}</em>;
    }
    if (part.strong) {
      content = <strong>{content}</strong>;
    }
    return <React.Fragment key={`${part.key}-${paragraphIndex}`}>{content}</React.Fragment>;
  };

  return (
    <>
      {paragraphs.map((paragraph, paragraphIndex) => {
        const hasCitations = paragraph.some((part) => part.type === "citation");
        const nodes: React.ReactNode[] = [];
        let claimParts: AnswerTextPart[] = [];
        let claimIndex = 0;
        const pushClaim = (
          citationPart: Extract<KeyedAnswerPart, { type: "citation" }> | undefined
        ): void => {
          const selected = citationPart !== undefined && selectedCitationKey === citationPart.key;
          const key = `claim-${paragraphIndex}-${claimIndex}`;
          claimIndex += 1;
          if (citationPart) {
            const { leading, lastWord } = splitClaimBeforeCitation(claimParts);
            const citationNode = renderCitation(citationPart, paragraphIndex);
            nodes.push(
              <span
                className={
                  selected ? mergeClasses(classes.claim, classes.claimSelected) : classes.claim
                }
                data-testid="inquiry-claim"
                key={key}
              >
                {leading.map((part) => renderTextPart(part))}
                <span className={classes.keep} data-testid="inquiry-keep" key={`keep-${key}`}>
                  {lastWord.map((part) => renderTextPart(part))}
                  {citationNode}
                </span>
              </span>
            );
          } else {
            nodes.push(
              <span className={classes.claim} data-testid="inquiry-claim" key={key}>
                {claimParts.map((part) => renderTextPart(part))}
              </span>
            );
          }
          claimParts = [];
        };
        for (const part of paragraph) {
          if (part.type === "citation") {
            pushClaim(part);
          } else {
            claimParts.push(part);
          }
        }
        if (claimParts.length > 0) {
          pushClaim(undefined);
        }
        return (
          <p
            className={
              hasCitations ? classes.cited : mergeClasses(classes.cited, classes.citedPlain)
            }
            data-testid="inquiry-cited"
            key={`paragraph-${paragraphIndex}`}
          >
            {nodes}
          </p>
        );
      })}
    </>
  );
}
