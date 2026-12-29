import { useInquirySourcesStyles } from "./InquirySources.styles";
import type { InquirySourcesClasses } from "./InquirySources.types";

/** Returns Griffel classes for the sources list of a turn. */
export function useInquirySources(): InquirySourcesClasses {
  const styles = useInquirySourcesStyles();
  return {
    sources: styles.sources,
    toggle: styles.toggle,
    sourceList: styles.sourceList,
    source: styles.source,
    sourceSelected: `${styles.source} ${styles.sourceSelected}`,
    sourceNumber: styles.sourceNumber,
    sourceMain: styles.sourceMain,
    sourceTitle: styles.sourceTitle,
    sourceMeta: styles.sourceMeta,
    sourceOriginal: styles.sourceOriginal,
  };
}
