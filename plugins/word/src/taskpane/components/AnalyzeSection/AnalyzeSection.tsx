import * as React from "react";
import { WandRegular } from "@fluentui/react-icons";
import { ANALYZE_BUTTON_COPY } from "@stylistic/design";
import { ActionButtonSection } from "../ActionButtonSection";
import type { AnalyzeSectionProps } from "./AnalyzeSection.types";
import { useAnalyzeSection } from "./AnalyzeSection.hooks";

/** Renders the primary "analyze" CTA with a wand icon and inline spinner. */
export function AnalyzeSection({ isLoading, onAnalyze }: AnalyzeSectionProps): React.JSX.Element {
  const classes = useAnalyzeSection();
  return (
    <ActionButtonSection
      appearance="primary"
      label={ANALYZE_BUTTON_COPY.label}
      loadingLabel={ANALYZE_BUTTON_COPY.loadingLabel}
      icon={<WandRegular aria-hidden="true" />}
      buttonTestId="analyze-button"
      spinnerTestId="analyze-spinner"
      classes={classes}
      isLoading={isLoading}
      onAction={onAnalyze}
    />
  );
}
