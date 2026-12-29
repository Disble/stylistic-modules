import { useInquiryAnswerStyles } from "./InquiryAnswer.styles";
import type { InquiryAnswerClasses } from "./InquiryAnswer.types";

/** Returns Griffel classes for the answer of one turn. */
export function useInquiryAnswer(): InquiryAnswerClasses {
  const styles = useInquiryAnswerStyles();
  return {
    answer: styles.answer,
    citation: styles.citation,
  };
}
