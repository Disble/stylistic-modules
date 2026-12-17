import { WORD_COMMENTS_COPY } from "@stylistic/design";
import type { SwitchSectionContent } from "../SwitchSection";

/** Copy and test id the shared switch section renders for the Word comments setting. */
export const WORD_COMMENTS_SWITCH: SwitchSectionContent = {
  label: WORD_COMMENTS_COPY.label,
  hint: WORD_COMMENTS_COPY.hint,
  testId: "word-comments-switch",
};
