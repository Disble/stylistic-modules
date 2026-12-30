import { useInquirySourcesStyles } from "./InquirySources.styles";
import type { InquirySourcesClasses } from "./InquirySources.types";

/** Returns Griffel classes for the sources list of a turn. */
export function useInquirySources(): InquirySourcesClasses {
  const styles = useInquirySourcesStyles();
  return {
    sources: styles.sources,
    toggle: styles.toggle,
    toggleIcon: styles.toggleIcon,
    toggleIconClosed: styles.toggleIconClosed,
    sourceList: styles.sourceList,
    source: styles.source,
    sourceSelected: styles.sourceSelected,
    sourceNumber: styles.sourceNumber,
    sourceMain: styles.sourceMain,
    sourceTitle: styles.sourceTitle,
    sourceSmall: styles.sourceSmall,
    sourceSmallSelected: styles.sourceSmallSelected,
    sourceExcerpt: styles.sourceExcerpt,
    sourceActions: styles.sourceActions,
    sourceButton: styles.sourceButton,
    sourceButtonSubtle: styles.sourceButtonSubtle,
  };
}
