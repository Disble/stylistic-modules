import type { SwitchSectionProps } from "@stylistic/ui";

/** Props required to render the Word comments switch. */
export type WordCommentsSectionProps = Pick<
  SwitchSectionProps,
  "checked" | "isDisabled" | "onChange"
>;
