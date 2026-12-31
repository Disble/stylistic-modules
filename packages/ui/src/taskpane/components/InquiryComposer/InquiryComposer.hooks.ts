import { useInquiryComposerStyles } from "./InquiryComposer.styles";
import type { InquiryComposerClasses } from "./InquiryComposer.types";

/** Returns Griffel classes for the question composer. */
export function useInquiryComposer(): InquiryComposerClasses {
  const styles = useInquiryComposerStyles();
  return {
    composer: styles.composer,
    srOnly: styles.srOnly,
    textarea: styles.textarea,
    row: styles.row,
    select: styles.select,
    send: styles.send,
    stop: styles.stop,
    scope: styles.scope,
    scopeText: styles.scopeText,
    link: styles.link,
    icon: styles.icon,
  };
}
