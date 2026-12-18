/** Editorial categories the add-in knows, in the fixed order a tally lists them (shared with the legacy add-in). */
export { KNOWN_CATEGORIES } from "@stylistic/core";

/** Combining diacritical marks, removed once a category is decomposed. */
export const CATEGORY_DIACRITIC_PATTERN = /[\u0300-\u036f]/g;
