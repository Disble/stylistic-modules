import { useInquiryTurnStyles } from "./InquiryTurn.styles";
import type { InquiryTurnClasses } from "./InquiryTurn.types";

/** Returns Griffel classes for one exchange of the conversation. */
export function useInquiryTurn(): InquiryTurnClasses {
  const styles = useInquiryTurnStyles();
  return {
    question: styles.question,
    allowed: styles.allowed,
    skipped: styles.skipped,
  };
}
