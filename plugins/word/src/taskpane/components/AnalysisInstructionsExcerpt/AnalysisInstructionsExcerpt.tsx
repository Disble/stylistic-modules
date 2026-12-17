import * as React from "react";
import { INSTRUCTIONS_EXCERPT_TITLE } from "@stylistic/design";
import type { AnalysisInstructionsExcerptProps } from "./AnalysisInstructionsExcerpt.types";
import { useAnalysisInstructionsExcerpt } from "./AnalysisInstructionsExcerpt.hooks";

/** Renders the user's saved correction instructions, clamped to two lines. */
export function AnalysisInstructionsExcerpt({
  text,
}: AnalysisInstructionsExcerptProps): React.JSX.Element {
  const classes = useAnalysisInstructionsExcerpt();

  return (
    <figure className={classes.root} data-testid="analysis-instructions-excerpt">
      <figcaption className={classes.caption} data-testid="analysis-instructions-caption">
        {INSTRUCTIONS_EXCERPT_TITLE}
      </figcaption>
      <blockquote className={classes.quote} data-testid="analysis-instructions-quote">
        «{text}»
      </blockquote>
    </figure>
  );
}
