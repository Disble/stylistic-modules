import { mergeClasses } from "@fluentui/react-components";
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
export function useInquiryReference(card: Readonly<InquiryCard>): InquiryReferenceClasses {
  const cardStyles = useResultSuggestionCardStyles();
  const styles = useInquiryReferenceStyles();
  const accent = getCategoryAccent(card.category);
  return {
    root: styles.root,
    toggle: styles.toggle,
    toggleIcon: styles.toggleIcon,
    toggleIconClosed: styles.toggleIconClosed,
    title: styles.title,
    short: styles.short,
    detail: styles.detail,
    group: styles.group,
    fieldLabel: styles.fieldLabel,
    original: styles.original,
    proposal: styles.proposal,
    foldedLine: styles.foldedLine,
    justification: styles.justification,
    srOnly: styles.srOnly,
    badgeRow: cardStyles.badgeRow,
    categoryPill: mergeClasses(
      cardStyles.categoryPillBase,
      resolveCategoryClass(cardStyles, accent),
      styles.categoryPill
    ),
    severityIndicator: cardStyles.severityIndicator,
    severityDot: card.severity
      ? mergeClasses(cardStyles.severityDotBase, resolveSeverityDotClass(cardStyles, card.severity))
      : "",
    severityLabel: mergeClasses(cardStyles.severityLabel, styles.severityLabel),
  };
}
