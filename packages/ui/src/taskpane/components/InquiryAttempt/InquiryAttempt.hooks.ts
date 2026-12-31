import { useInquiryAttemptStyles } from "./InquiryAttempt.styles";
import type { InquiryAttemptClasses } from "./InquiryAttempt.types";

/** Returns Griffel classes for one interrupted attempt. */
export function useInquiryAttempt(): InquiryAttemptClasses {
  const styles = useInquiryAttemptStyles();
  return {
    question: styles.question,
    allowed: styles.allowed,
    partial: styles.partial,
    partialMark: styles.partialMark,
    notice: styles.notice,
    noticeStopped: styles.noticeStopped,
    noticeTitle: styles.noticeTitle,
    noticeHelp: styles.noticeHelp,
    noticeActions: styles.noticeActions,
    noticeButton: styles.noticeButton,
    noticePrimary: styles.noticePrimary,
    noticeIconWarning: styles.noticeIconWarning,
    noticeIconStopped: styles.noticeIconStopped,
    retryIcon: styles.retryIcon,
    small: styles.small,
  };
}
