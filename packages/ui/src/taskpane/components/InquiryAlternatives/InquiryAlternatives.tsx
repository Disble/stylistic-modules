import * as React from "react";
import { mergeClasses } from "@fluentui/react-components";
import { ChevronRightRegular } from "@fluentui/react-icons";
import { wordChangeSegments } from "@stylistic/core";
import { INQUIRY_ALTERNATIVES_COPY } from "./InquiryAlternatives.constants";
import {
  alternativeBaseText,
  buildAlternativeBases,
  chooseAlternativeBase,
} from "./InquiryAlternatives.helpers";
import { useAlternativeId, useInquiryAlternatives } from "./InquiryAlternatives.hooks";
import type { InquiryAlternativesProps } from "./InquiryAlternatives.types";

/** Renders the offered wordings of a turn with their optional word comparison. */
export function InquiryAlternatives({
  alternatives,
  card,
  isOpen,
  baseOf,
  onToggle,
  onSelectBase,
  onUse,
}: InquiryAlternativesProps): React.JSX.Element {
  const classes = useInquiryAlternatives();
  const idBase = useAlternativeId();
  const bases = buildAlternativeBases(card);
  const hasBases = bases.original !== undefined || bases.initial !== undefined;
  const canUse = onUse !== undefined && card.type === "track-change";

  return (
    <section
      aria-label={alternatives.title}
      className={classes.alternatives}
      data-testid="inquiry-alternatives"
    >
      <h3 className={classes.title}>{alternatives.title}</h3>
      <ul className={classes.list}>
        {alternatives.options.map((option, optionIndex) => {
          const open = isOpen(optionIndex);
          const intentId = `${idBase}-intent-${optionIndex}`;
          const differenceId = `${idBase}-difference-${optionIndex}`;
          const chosen = chooseAlternativeBase(bases, baseOf(optionIndex));
          const base = alternativeBaseText(bases, chosen);
          const segments = open && base !== undefined ? wordChangeSegments(base, option.text) : [];
          const toggleClass = open
            ? mergeClasses(classes.toggle, classes.toggleOpen)
            : classes.toggle;
          const iconClass = open
            ? mergeClasses(classes.toggleIcon, classes.toggleIconOpen)
            : classes.toggleIcon;

          return (
            <li className={classes.option} data-testid="inquiry-alternative" key={optionIndex}>
              <p
                className={classes.small}
                data-testid="inquiry-alternative-intent"
                id={intentId}
              >
                {option.intent}
              </p>
              <p className={classes.text} data-testid="inquiry-alternative-text">
                {option.text}
              </p>
              {canUse ? (
                <button
                  aria-describedby={intentId}
                  className={classes.use}
                  data-testid="inquiry-use-alternative"
                  onClick={() => onUse(option.text)}
                  type="button"
                >
                  {INQUIRY_ALTERNATIVES_COPY.use}
                </button>
              ) : null}
              {hasBases ? (
                <div>
                  <button
                    aria-controls={open ? differenceId : undefined}
                    aria-describedby={intentId}
                    aria-expanded={open}
                    className={toggleClass}
                    data-testid="inquiry-differences-toggle"
                    onClick={() => onToggle(optionIndex)}
                    type="button"
                  >
                    {INQUIRY_ALTERNATIVES_COPY.differences}
                    <ChevronRightRegular aria-hidden="true" className={iconClass} />
                  </button>
                  {open ? (
                    <div
                      className={classes.diff}
                      data-testid="inquiry-differences"
                      id={differenceId}
                    >
                      <div
                        aria-label={INQUIRY_ALTERNATIVES_COPY.compareWith}
                        className={classes.bases}
                        data-testid="inquiry-differences-bases"
                        role="group"
                      >
                        <p className={mergeClasses(classes.small, classes.basesLabel)}>
                          {INQUIRY_ALTERNATIVES_COPY.compareWith}
                        </p>
                        {bases.original !== undefined ? (
                          <button
                            aria-pressed={chosen === "original"}
                            className={
                              chosen === "original"
                                ? mergeClasses(classes.chip, classes.chipSelected)
                                : classes.chip
                            }
                            data-testid="inquiry-base-original"
                            onClick={() => onSelectBase(optionIndex, "original")}
                            type="button"
                          >
                            {INQUIRY_ALTERNATIVES_COPY.original}
                          </button>
                        ) : null}
                        {bases.initial !== undefined ? (
                          <button
                            aria-pressed={chosen === "initial"}
                            className={
                              chosen === "initial"
                                ? mergeClasses(classes.chip, classes.chipSelected)
                                : classes.chip
                            }
                            data-testid="inquiry-base-initial"
                            onClick={() => onSelectBase(optionIndex, "initial")}
                            type="button"
                          >
                            {INQUIRY_ALTERNATIVES_COPY.initial}
                          </button>
                        ) : null}
                      </div>
                      <p className={classes.diffText} data-testid="inquiry-difference-text">
                        {segments.map((segment, segmentIndex) => {
                          if (segment.kind === "equal") {
                            return <React.Fragment key={segmentIndex}>{segment.text}</React.Fragment>;
                          }
                          if (segment.kind === "removed") {
                            return (
                              <del className={classes.removed} key={segmentIndex}>
                                <span className={classes.srOnly}>
                                  {INQUIRY_ALTERNATIVES_COPY.removePrefix}
                                </span>
                                {segment.text}
                                <span className={classes.srOnly}>
                                  {INQUIRY_ALTERNATIVES_COPY.removeSuffix}
                                </span>
                              </del>
                            );
                          }
                          return (
                            <ins className={classes.added} key={segmentIndex}>
                              <span className={classes.srOnly}>
                                {INQUIRY_ALTERNATIVES_COPY.addPrefix}
                              </span>
                              {segment.text}
                              <span className={classes.srOnly}>
                                {INQUIRY_ALTERNATIVES_COPY.addSuffix}
                              </span>
                            </ins>
                          );
                        })}
                      </p>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {canUse ? (
        <p className={classes.note} data-testid="inquiry-alternatives-note">
          {INQUIRY_ALTERNATIVES_COPY.useNote}
        </p>
      ) : null}
    </section>
  );
}
