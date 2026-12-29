import * as React from "react";
import { InquiryActivity } from "../InquiryActivity";
import { InquiryAnswer } from "../InquiryAnswer";
import { InquirySources } from "../InquirySources";
import { INQUIRY_TURN_COPY } from "./InquiryTurn.constants";
import { revealOnMount } from "./InquiryTurn.helpers";
import { useInquiryTurn } from "./InquiryTurn.hooks";
import type { InquiryTurnProps } from "./InquiryTurn.types";

/** Renders one exchange of the conversation with its answer, sources and activity. */
export function InquiryTurn({
  turn,
  isSourcesOpen,
  isActivityOpen,
  selectedSource,
  selectionFocus,
  onOpenCitation,
  onOpenOriginal,
  onToggleActivity,
  onToggleSources,
}: InquiryTurnProps): React.JSX.Element {
  const classes = useInquiryTurn();

  return (
    <div className={classes.exchange} data-testid="inquiry-exchange" ref={revealOnMount}>
      {turn.webAllowed ? (
        <p className={classes.allowed} data-testid="inquiry-web-allowed">
          {INQUIRY_TURN_COPY.webAllowed}
        </p>
      ) : (
        <p className={classes.question} data-testid="inquiry-asked">
          {turn.question}
        </p>
      )}
      {turn.activity.length > 0 ? (
        <InquiryActivity
          activity={turn.activity}
          isOpen={isActivityOpen}
          onToggle={onToggleActivity}
        />
      ) : null}
      <InquiryAnswer answer={turn.answer} sources={turn.sources} onOpenCitation={onOpenCitation} />
      {turn.sources.length > 0 ? (
        <InquirySources
          turnId={turn.id}
          sources={turn.sources}
          isOpen={isSourcesOpen}
          selected={selectedSource}
          selectionFocus={selectionFocus}
          onToggle={onToggleSources}
          onOpenOriginal={onOpenOriginal}
        />
      ) : null}
    </div>
  );
}
