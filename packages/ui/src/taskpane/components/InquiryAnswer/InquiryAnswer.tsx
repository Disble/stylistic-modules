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

        const pushTextClaim = (): void => {
          if (claimParts.every((part) => part.text.trim() === "")) {
            claimParts = [];
            return;
          }
          const key = `claim-${paragraphIndex}-${claimIndex}`;
          claimIndex += 1;
          nodes.push(
            <span className={classes.claim} data-testid="inquiry-claim" key={key}>
              {claimParts.map((part) => renderTextPart(part))}
            </span>
          );
          claimParts = [];
        };

        const pushCitationGroup = (
          citations: ReadonlyArray<Extract<KeyedAnswerPart, { type: "citation" }>>
        ): void => {
          const key = `claim-${paragraphIndex}-${claimIndex}`;
          claimIndex += 1;
          const { leading, lastWord } = splitClaimBeforeCitation(claimParts);
          claimParts = [];
          const hasPassage = leading.length > 0 || lastWord.length > 0;
          const selected =
            hasPassage && citations.some((citation) => selectedCitationKey === citation.key);
          const citationNodes = citations.map((citation) =>
            renderCitation(citation, paragraphIndex)
          );
          const citationRow = (
            <span className={classes.keep} data-testid="inquiry-keep" key={`keep-${key}`}>
              {lastWord.map((part) => renderTextPart(part))}
              {citationNodes}
            </span>
          );
          if (!hasPassage) {
            nodes.push(<React.Fragment key={key}>{citationRow}</React.Fragment>);
            return;
          }
          nodes.push(
            <span
              className={
                selected ? mergeClasses(classes.claim, classes.claimSelected) : classes.claim
              }
              data-testid="inquiry-claim"
              key={key}
            >
              {leading.map((part) => renderTextPart(part))}
              {citationRow}
            </span>
          );
        };

        for (let index = 0; index < paragraph.length; index += 1) {
          const part = paragraph[index];
          if (!part) {
            continue;
          }
          if (part.type !== "citation") {
            claimParts.push(part);
            continue;
          }
          const group: Array<Extract<KeyedAnswerPart, { type: "citation" }>> = [part];
          let scan = index + 1;
          while (scan < paragraph.length) {
            const next = paragraph[scan];
            if (!next) {
              scan += 1;
              continue;
            }
            if (next.type === "citation") {
              group.push(next);
              scan += 1;
              continue;
            }
            let probe = scan;
            while (probe < paragraph.length) {
              const candidate = paragraph[probe];
              if (
                candidate !== undefined &&
                candidate.type === "text" &&
                candidate.text.trim() === ""
              ) {
                probe += 1;
                continue;
              }
              break;
            }
            const after = paragraph[probe];
            if (after !== undefined && after.type === "citation") {
              scan = probe;
              continue;
            }
            break;
          }
          pushCitationGroup(group);
          index = scan - 1;
        }
        if (claimParts.length > 0) {
          pushTextClaim();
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
