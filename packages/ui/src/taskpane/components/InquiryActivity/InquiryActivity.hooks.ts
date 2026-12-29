import { useInquiryActivityStyles } from "./InquiryActivity.styles";
import type { InquiryActivityClasses } from "./InquiryActivity.types";

/** Returns Griffel classes for the activity summary of a turn. */
export function useInquiryActivity(): InquiryActivityClasses {
  const styles = useInquiryActivityStyles();
  return {
    activity: styles.activity,
    toggle: styles.toggle,
    activityList: styles.activityList,
    activityError: styles.activityError,
  };
}
