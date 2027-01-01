import { useInquiryAnswerStyles } from "./InquiryAnswer.styles";
import type { InquiryAnswerClasses } from "./InquiryAnswer.types";

/** Returns Griffel classes for the answer of one turn. */
export function useInquiryAnswer(): InquiryAnswerClasses {
  const styles = useInquiryAnswerStyles();
  return {
    answer: styles.answer,
    answerHead: styles.answerHead,
    avatar: styles.avatar,
    cited: styles.cited,
    citedPlain: styles.citedPlain,
    claim: styles.claim,
    claimSelected: styles.claimSelected,
    keep: styles.keep,
    citation: styles.citation,
    citationHover: styles.citationHover,
    citationSelected: styles.citationSelected,
    declinedLine: styles.declinedLine,
    declinedIcon: styles.declinedIcon,
  };
}
