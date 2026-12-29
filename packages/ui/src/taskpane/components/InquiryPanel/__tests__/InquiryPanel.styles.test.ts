import { describe, expect, it, vi } from "vitest";

vi.mock("@fluentui/react-components", () => ({
  makeStyles: (styles: Record<string, unknown>) => () => styles,
  tokens: new Proxy({}, { get: (_target, key) => `tokens.${String(key)}` }),
}));

import { useInquiryReferenceStyles } from "../../InquiryReference/InquiryReference.styles";
import { useResultSuggestionCardStyles } from "../../ResultSuggestionCard/ResultSuggestionCard.styles";
import { useInquiryPanelStyles } from "../InquiryPanel.styles";

describe("inquiry panel styles", () => {
  it("reaches both side edges with the composer border, like the mockup", () => {
    const composer = useInquiryPanelStyles().composer as unknown as Record<string, unknown>;

    expect(composer.marginLeft).toBe("-16px");
    expect(composer.marginRight).toBe("-16px");
    expect(composer.paddingLeft).toBe("16px");
    expect(composer.paddingRight).toBe("16px");
    expect(composer.paddingTop).toBe("tokens.spacingVerticalM");
    expect(composer.paddingBottom).toBe("tokens.spacingVerticalM");
  });

  it("keeps the card severity offset and centers it only inside the inquiry reference", () => {
    const cardStyles = useResultSuggestionCardStyles() as unknown as Record<
      string,
      Record<string, unknown>
    >;
    const referenceStyles = useInquiryReferenceStyles() as unknown as Record<
      string,
      Record<string, unknown>
    >;

    expect(cardStyles.severityLabel?.position).toBe("relative");
    expect(cardStyles.severityLabel?.bottom).toBe("2px");
    expect(referenceStyles.severityLabel?.position).toBe("relative");
    expect(referenceStyles.severityLabel?.bottom).toBe("0");
    expect(cardStyles.severityIndicator?.alignItems).toBe("center");
    expect(cardStyles.categoryPillBase?.alignItems).toBe("center");
  });

  it("draws the folded original regular and the proposal semibold", () => {
    const referenceStyles = useInquiryReferenceStyles() as unknown as Record<
      string,
      Record<string, unknown>
    >;

    expect(referenceStyles.original?.fontWeight).toBe("tokens.fontWeightRegular");
    expect(referenceStyles.proposal?.fontWeight).toBe("tokens.fontWeightSemibold");
  });
});
