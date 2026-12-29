import type { InquiryCard } from "@stylistic/core";
import {
  getCategoryAccent,
  resolveCategoryClass,
  resolveSeverityDotClass,
} from "../ResultSuggestionCard/ResultSuggestionCard.helpers";
import { useResultSuggestionCardStyles } from "../ResultSuggestionCard/ResultSuggestionCard.styles";
import { useInquiryReferenceStyles } from "./InquiryReference.styles";
import type { InquiryReferenceClasses } from "./InquiryReference.types";

/** Returns Griffel classes for the card reference, reusing the card's pill and severity styles. */
export function useInquiryReference(
  card: Readonly<InquiryCard>,
  isOpen: boolean
): InquiryReferenceClasses {
  const cardStyles = useResultSuggestionCardStyles();
  const styles = useInquiryReferenceStyles();
  const accent = getCategoryAccent(card.category);
  return {
    root: styles.root,
    toggle: styles.toggle,
    title: styles.title,
    short: styles.short,
    detail: styles.detail,
    lines: styles.lines,
    original: styles.original,
    proposal: isOpen ? `${styles.proposal} ${styles.proposalOpen}` : styles.proposal,
    foldedLine: styles.foldedLine,
    justification: styles.justification,
    srOnly: styles.srOnly,
    badgeRow: cardStyles.badgeRow,
    categoryPill:
      `${cardStyles.categoryPillBase} ${resolveCategoryClass(cardStyles, accent)}`.trim(),
    severityIndicator: cardStyles.severityIndicator,
    severityDot: card.severity
      ? `${cardStyles.severityDotBase} ${resolveSeverityDotClass(cardStyles, card.severity)}`.trim()
      : "",
    severityLabel: `${cardStyles.severityLabel} ${styles.severityLabel}`.trim(),
  };
}
