import { webDarkTheme, webLightTheme } from "@fluentui/react-components";
import { describe, expect, it } from "vitest";
import { paneTheme, paneTokens } from "..";

/** WCAG contrast ratio of two `#RRGGBB` colours. */
function contrast(first: string, second: string): number {
  const luminance = (hex: string): number => {
    const [r, g, b] = [1, 3, 5].map((start) => {
      const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

/** The category badges of a card and the analysis pills: their text and background tokens. */
const BADGES = ["Cornflower", "Lavender", "LightTeal", "Peach", "Mink", "Marigold"]
  .map((palette) => [`colorPalette${palette}Foreground2`, `colorPalette${palette}Background2`])
  .concat([["colorBrandForeground2", "colorBrandBackground2"]]);

describe("paneTheme", () => {
  it("keeps the light pane exactly as it was", () => {
    const { fluent, background } = paneTheme(false);
    expect(fluent).toMatchObject(webLightTheme);
    expect(fluent).toMatchObject({
      stylisticPillMutedForeground: "#707070",
      stylisticPillDotBackground: "#C7C7C7",
      stylisticInstructionsBackground: "#F5F8FC",
      stylisticQuillHalo: "#F3F8FE",
      stylisticQuillPaper: "#FFFFFF",
      stylisticQuillInk: "#0F6CBD",
    });
    expect(background).toBe("#fafafa");
  });

  it("draws the dark pane on Fluent's dark theme, behind a page of its background", () => {
    const { fluent, background } = paneTheme(true);
    expect(fluent.colorNeutralBackground1).toBe(webDarkTheme.colorNeutralBackground1);
    expect(fluent.colorNeutralForeground1).toBe(webDarkTheme.colorNeutralForeground1);
    expect(background).toBe(webDarkTheme.colorNeutralBackground1);
  });

  it("gives every badge of the dark pane a contrast of at least 7:1", () => {
    const fluent = paneTheme(true).fluent as unknown as Record<string, string>;
    for (const [text, fill] of BADGES) {
      expect(contrast(fluent[text], fluent[fill])).toBeGreaterThanOrEqual(7);
    }
    expect(
      contrast(fluent.stylisticPillMutedForeground, fluent.colorNeutralBackground1)
    ).toBeGreaterThanOrEqual(7);
  });

  it("defines in both themes every variable the pane's styles read", () => {
    for (const dark of [false, true]) {
      const fluent = paneTheme(dark).fluent as unknown as Record<string, string>;
      for (const reference of Object.values(paneTokens)) {
        const name = /^var\(--(\w+)\)$/.exec(reference)?.[1] ?? "";
        expect(fluent[name]).toMatch(/^#[0-9A-Fa-f]{6}$/);
      }
    }
  });
});
