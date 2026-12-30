import type {
  InquiryAlternativeBase,
  InquiryAlternativeBases,
  InquiryAlternativeCard,
} from "./InquiryAlternatives.types";

/** Whether a card carries a text that can be compared with an option. */
function hasText(value: string | undefined): value is string {
  return typeof value === "string" && value.length > 0;
}

/** The texts of the card an option can be compared with, as the reference shows them. */
export function buildAlternativeBases(
  card: Readonly<InquiryAlternativeCard>
): InquiryAlternativeBases {
  const original = card.original ?? card.anchor;
  const initial = card.type === "comment-only" ? undefined : card.suggestedText;
  return {
    ...(hasText(original) ? { original } : {}),
    ...(hasText(initial) ? { initial } : {}),
  };
}

/** The base to show: the chosen one when it exists, else the initial suggestion, else the original. */
export function chooseAlternativeBase(
  bases: InquiryAlternativeBases,
  chosen: InquiryAlternativeBase | undefined
): InquiryAlternativeBase | undefined {
  if (chosen === "initial" && bases.initial !== undefined) {
    return "initial";
  }
  if (chosen === "original" && bases.original !== undefined) {
    return "original";
  }
  if (bases.initial !== undefined) {
    return "initial";
  }
  return bases.original !== undefined ? "original" : undefined;
}

/** The text of the base chosen for comparison. */
export function alternativeBaseText(
  bases: InquiryAlternativeBases,
  base: InquiryAlternativeBase | undefined
): string | undefined {
  if (base === "initial") {
    return bases.initial;
  }
  return base === "original" ? bases.original : undefined;
}
