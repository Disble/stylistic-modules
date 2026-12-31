import * as React from "react";
import { mergeClasses } from "@fluentui/react-components";
import { ChevronUpRegular } from "@fluentui/react-icons";
import { splitCitations } from "@stylistic/core";
import { INQUIRY_SOURCES_COPY } from "./InquirySources.constants";
import { focusOnMount, sourceKind, sourcesLabel } from "./InquirySources.helpers";
import { useInquirySources } from "./InquirySources.hooks";
import type { InquirySourcesProps } from "./InquirySources.types";

/** Renders the collapsed sources of one turn with their details, excerpt and actions. */
export function InquirySources({
  turnId,
  sources,
  isOpen,
  selected,
  selectionFocus,
  onToggle,
  onOpenOriginal,
  onReturnToPassage,
}: InquirySourcesProps): React.JSX.Element {
  const classes = useInquirySources();
  const iconClass = isOpen
    ? classes.toggleIcon
    : mergeClasses(classes.toggleIcon, classes.toggleIconClosed);
  return (
    <section className={classes.sources}>
      <button
        aria-expanded={isOpen}
        className={classes.toggle}
        data-testid="inquiry-sources-toggle"
        onClick={onToggle}
        type="button"
      >
        {sourcesLabel(sources.length)}
        <ChevronUpRegular aria-hidden="true" className={iconClass} />
      </button>
      {isOpen ? (
        <ol className={classes.sourceList} data-testid="inquiry-sources-list">
          {sources.map((source) => {
            const isSelected = selected === source.number;
            const selectionKey = isSelected ? `${source.number}-${selectionFocus ?? 0}` : "";
            const smallClass = isSelected
              ? mergeClasses(classes.sourceSmall, classes.sourceSmallSelected)
              : classes.sourceSmall;
            const kind = sourceKind(source.kind);
            const meta = source.consultedAt
              ? `${kind} · ${INQUIRY_SOURCES_COPY.consulted} ${source.consultedAt}`
              : kind;
            return (
              <li
                aria-current={isSelected ? "true" : undefined}
                className={
                  isSelected ? mergeClasses(classes.source, classes.sourceSelected) : classes.source
                }
                data-testid="inquiry-source"
                id={`inquiry-source-${turnId}-${source.number}`}
                key={selectionKey || `${source.number}`}
                ref={isSelected ? focusOnMount : undefined}
                tabIndex={-1}
              >
                <span className={classes.sourceNumber}>[{source.number}]</span>
                <div className={classes.sourceMain}>
                  <p className={classes.sourceTitle} data-testid="inquiry-source-title">
                    {source.title}
                  </p>
                  <p className={smallClass}>{meta}</p>
                  {source.excerpt ? (
                    <p className={classes.sourceExcerpt} data-testid="inquiry-source-excerpt">
                      {splitCitations(source.excerpt, []).reduceRight<React.ReactNode>(
                        (rest, part) => {
                          if (part.type !== "text") {
                            return rest;
                          }
                          let content: React.ReactNode = part.text;
                          if (part.emphasized) {
                            content = <em>{content}</em>;
                          }
                          if (part.strong) {
                            content = <strong>{content}</strong>;
                          }
                          return (
                            <>
                              {content}
                              {rest}
                            </>
                          );
                        },
                        null
                      )}
                    </p>
                  ) : null}
                  <div className={classes.sourceActions}>
                    <button
                      className={classes.sourceButton}
                      data-testid="inquiry-source-return"
                      onClick={() => onReturnToPassage(source.number)}
                      type="button"
                    >
                      {INQUIRY_SOURCES_COPY.returnToPassage}
                    </button>
                    <button
                      className={mergeClasses(classes.sourceButton, classes.sourceButtonSubtle)}
                      data-testid="inquiry-source-original"
                      onClick={() => onOpenOriginal(source.url)}
                      type="button"
                    >
                      {INQUIRY_SOURCES_COPY.openOriginal}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}
    </section>
  );
}
