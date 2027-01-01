import { useInquiryActivityStyles } from "./InquiryActivity.styles";
import type { InquiryActivityClasses } from "./InquiryActivity.types";

/** Returns Griffel classes for the activity block of a turn. */
export function useInquiryActivity(): InquiryActivityClasses {
  const styles = useInquiryActivityStyles();
  return {
    activity: styles.activity,
    summary: styles.summary,
    stepLine: styles.stepLine,
    clickable: styles.clickable,
    steps: styles.steps,
    stepsIndented: styles.stepsIndented,
    live: styles.live,
    liveDot: styles.liveDot,
    liveLabel: styles.liveLabel,
    elapsed: styles.elapsed,
    check: styles.check,
    dismiss: styles.dismiss,
    plainSummary: styles.plainSummary,
    chevron: styles.chevron,
    chevronOpen: styles.chevronOpen,
    stepDetail: styles.stepDetail,
    detailTerm: styles.detailTerm,
    detailValue: styles.detailValue,
  };
}
