import { useInquiryReferenceStyles } from "./InquiryReference.styles";
import type { InquiryReferenceClasses } from "./InquiryReference.types";

/** Returns Griffel classes for the card reference; folded texts stay on one line. */
export function useInquiryReference(isOpen: boolean): InquiryReferenceClasses {
  const styles = useInquiryReferenceStyles();
  return {
    root: styles.root,
    toggle: styles.toggle,
    rows: styles.rows,
    label: styles.label,
    text: isOpen ? styles.text : `${styles.text} ${styles.folded}`,
  };
}
