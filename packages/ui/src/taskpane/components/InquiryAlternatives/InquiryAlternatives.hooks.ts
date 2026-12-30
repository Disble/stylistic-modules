import * as React from "react";
import { useInquiryAlternativesStyles } from "./InquiryAlternatives.styles";
import type { InquiryAlternativesClasses } from "./InquiryAlternatives.types";

/** Stable identifier base for one turn's alternatives. */
export function useAlternativeId(): string {
  return React.useId();
}

/** Returns Griffel classes for the alternatives of a turn. */
export function useInquiryAlternatives(): InquiryAlternativesClasses {
  const styles = useInquiryAlternativesStyles();
  return {
    alternatives: styles.alternatives,
    title: styles.title,
    list: styles.list,
    option: styles.option,
    small: styles.small,
    text: styles.text,
    toggle: styles.toggle,
    toggleOpen: styles.toggleOpen,
    toggleIcon: styles.toggleIcon,
    toggleIconOpen: styles.toggleIconOpen,
    diff: styles.diff,
    bases: styles.bases,
    basesLabel: styles.basesLabel,
    chip: styles.chip,
    chipSelected: styles.chipSelected,
    diffText: styles.diffText,
    removed: styles.removed,
    added: styles.added,
    srOnly: styles.srOnly,
    use: styles.use,
    note: styles.note,
  };
}
