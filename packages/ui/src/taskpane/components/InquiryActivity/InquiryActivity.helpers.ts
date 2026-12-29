import { INQUIRY_ACTIVITY_COPY } from "./InquiryActivity.constants";

/** Label of the activity toggle of a turn. */
export function activityLabel(count: number): string {
  return `${INQUIRY_ACTIVITY_COPY.title} (${count})`;
}
