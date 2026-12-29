import * as React from "react";
import { Button } from "@fluentui/react-components";
import { ChevronDownRegular, ChevronUpRegular } from "@fluentui/react-icons";
import { INQUIRY_SOURCES_COPY } from "./InquirySources.constants";
import { consultedDate, focusOnMount, sourceKind, sourcesLabel } from "./InquirySources.helpers";
import { useInquirySources } from "./InquirySources.hooks";
import type { InquirySourcesProps } from "./InquirySources.types";

/** Renders the collapsed sources of one turn with their details and original links. */
export function InquirySources({
  turnId,
  sources,
  isOpen,
  selected,
  selectionFocus,
  onToggle,
  onOpenOriginal,
}: InquirySourcesProps): React.JSX.Element {
  const classes = useInquirySources();
  const Chevron = isOpen ? ChevronUpRegular : ChevronDownRegular;

  return (
    <section className={classes.sources}>
      <Button
        appearance="transparent"
        aria-expanded={isOpen}
        className={classes.toggle}
        data-testid="inquiry-sources-toggle"
        icon={<Chevron aria-hidden="true" />}
        iconPosition="after"
        onClick={onToggle}
        type="button"
      >
        {sourcesLabel(sources.length)}
      </Button>
      {isOpen ? (
        <ol className={classes.sourceList} data-testid="inquiry-sources-list">
          {sources.map((source) => {
            const isSelected = selected === source.number;
            const selectionKey = isSelected ? `${source.number}-${selectionFocus ?? 0}` : "";
            return (
              <li
                aria-current={isSelected ? "true" : undefined}
                className={isSelected ? classes.sourceSelected : classes.source}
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
                  <p className={classes.sourceMeta}>{sourceKind(source.kind)}</p>
                  {source.consultedAt ? (
                    <p className={classes.sourceMeta}>
                      {INQUIRY_SOURCES_COPY.consulted}: {consultedDate(source.consultedAt)}
                    </p>
                  ) : null}
                  <Button
                    appearance="subtle"
                    className={classes.sourceOriginal}
                    data-testid="inquiry-source-original"
                    onClick={() => onOpenOriginal(source.url)}
                    type="button"
                  >
                    {INQUIRY_SOURCES_COPY.openOriginal}
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}
    </section>
  );
}
