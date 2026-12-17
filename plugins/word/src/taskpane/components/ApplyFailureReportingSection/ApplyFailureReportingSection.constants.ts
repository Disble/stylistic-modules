import { APPLY_FAILURE_REPORTING_COPY } from "@stylistic/design";
import type { SwitchSectionContent } from "../SwitchSection";

/** Copy and test id the shared switch section renders for the apply-failure reporting setting. */
export const APPLY_FAILURE_REPORTING_SWITCH: SwitchSectionContent = {
  label: APPLY_FAILURE_REPORTING_COPY.label,
  hint: APPLY_FAILURE_REPORTING_COPY.description,
  testId: "apply-failure-reporting-switch",
};
