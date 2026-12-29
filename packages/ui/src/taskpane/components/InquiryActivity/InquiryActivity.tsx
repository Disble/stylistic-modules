import * as React from "react";
import { Button } from "@fluentui/react-components";
import { ChevronDownRegular, ChevronUpRegular } from "@fluentui/react-icons";
import { inquiryActivityLabel } from "@stylistic/core";
import { INQUIRY_ACTIVITY_COPY } from "./InquiryActivity.constants";
import { activityLabel } from "./InquiryActivity.helpers";
import { useInquiryActivity } from "./InquiryActivity.hooks";
import type { InquiryActivityProps } from "./InquiryActivity.types";

/** Renders the collapsed activity summary of one turn and its labeled lines when opened. */
export function InquiryActivity({
  activity,
  isOpen,
  onToggle,
}: InquiryActivityProps): React.JSX.Element {
  const classes = useInquiryActivity();
  const Chevron = isOpen ? ChevronUpRegular : ChevronDownRegular;

  return (
    <section className={classes.activity}>
      <Button
        appearance="transparent"
        aria-expanded={isOpen}
        className={classes.toggle}
        data-testid="inquiry-activity-toggle"
        icon={<Chevron aria-hidden="true" />}
        iconPosition="after"
        onClick={onToggle}
        type="button"
      >
        {activityLabel(activity.length)}
      </Button>
      {isOpen ? (
        <ul
          aria-label={INQUIRY_ACTIVITY_COPY.title}
          className={classes.activityList}
          data-testid="inquiry-activity-list"
        >
          {activity.map((item) => (
            <li
              className={item.outcome === "error" ? classes.activityError : undefined}
              data-outcome={item.outcome}
              data-testid="inquiry-activity-line"
              key={`${item.tool}-${item.query}-${item.outcome}-${item.durationMs}`}
            >
              {inquiryActivityLabel(item)}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
