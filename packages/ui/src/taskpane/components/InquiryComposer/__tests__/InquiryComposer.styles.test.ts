import { describe, expect, it, vi } from "vitest";

vi.mock("@fluentui/react-components", () => ({
  makeStyles: (styles: Record<string, unknown>) => () => styles,
  tokens: new Proxy({}, { get: (_target, key) => `tokens.${String(key)}` }),
}));

import { useInquiryComposerStyles } from "../InquiryComposer.styles";

/** A mocked style map keyed by slot name. */
type StyleMap = Record<string, Record<string, unknown>>;

/** Returns one slot of a mocked style hook as a plain record. */
function slotOf(styles: unknown, slot: string): Record<string, unknown> {
  const value = (styles as StyleMap)[slot];
  if (!value) {
    throw new Error(`Missing style slot: ${slot}`);
  }
  return value;
}

describe("inquiry composer styles", () => {
  it("lays out the composer with its border, responsive padding, growing field, select and 32px send button", () => {
    const composer = useInquiryComposerStyles() as unknown as StyleMap;
    const root = slotOf(composer, "composer");
    const textarea = slotOf(composer, "textarea");
    const row = slotOf(composer, "row");
    const select = slotOf(composer, "select");
    const send = slotOf(composer, "send");
    const label = slotOf(composer, "srOnly");

    expect(root).toMatchObject({
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr)",
      rowGap: "8px",
      flexShrink: 0,
      boxSizing: "border-box",
      paddingTop: "12px",
      paddingRight: "16px",
      paddingBottom: "12px",
      paddingLeft: "16px",
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "tokens.colorNeutralStroke2",
    });
    expect(root["@media (max-height: 600px)"]).toMatchObject({
      paddingTop: "8px",
      paddingBottom: "8px",
    });
    expect(label).toMatchObject({
      position: "absolute",
      width: "1px",
      height: "1px",
      overflow: "hidden",
      clipPath: "inset(50%)",
      whiteSpace: "nowrap",
    });
    expect(textarea).toMatchObject({
      display: "block",
      width: "100%",
      boxSizing: "border-box",
      paddingTop: "6px",
      paddingRight: "10px",
      paddingBottom: "6px",
      paddingLeft: "10px",
      border: "1px solid tokens.colorNeutralStroke1",
      borderBottomColor: "tokens.colorNeutralStrokeAccessible",
      borderRadius: "tokens.borderRadiusMedium",
      backgroundColor: "tokens.colorNeutralBackground1",
      resize: "none",
      fontSize: "tokens.fontSizeBase300",
      lineHeight: "tokens.lineHeightBase300",
      color: "tokens.colorNeutralForeground1",
      minHeight: "34px",
      maxHeight: "120px",
      fieldSizing: "content",
    });
    expect(textarea["@media (min-height: 601px)"]).toMatchObject({ minHeight: "54px" });
    expect(textarea["@media (max-height: 600px)"]).toMatchObject({ maxHeight: "74px" });
    expect(slotOf(textarea, ":focus-visible")).toMatchObject({
      outlineColor: "tokens.colorCompoundBrandStroke",
      outlineOffset: "-1px",
    });
    expect(slotOf(textarea, "::placeholder")).toMatchObject({
      color: "tokens.colorNeutralForeground3",
      opacity: 1,
    });
    expect(row).toMatchObject({ display: "flex", alignItems: "center", gap: "8px" });
    expect(select).toMatchObject({
      flex: "1",
      minWidth: 0,
      minHeight: "32px",
      paddingTop: "4px",
      paddingRight: "8px",
      paddingBottom: "4px",
      paddingLeft: "8px",
      border: "1px solid tokens.colorNeutralStroke1",
      borderBottomColor: "tokens.colorNeutralStrokeAccessible",
      borderRadius: "tokens.borderRadiusMedium",
      backgroundColor: "tokens.colorNeutralBackground1",
      textOverflow: "ellipsis",
    });
    expect(send).toMatchObject({
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "6px",
      boxSizing: "border-box",
      width: "32px",
      minHeight: "32px",
      paddingTop: "5px",
      paddingRight: "5px",
      paddingBottom: "5px",
      paddingLeft: "5px",
      flex: "none",
      marginLeft: "auto",
      border: "1px solid transparent",
      borderRadius: "tokens.borderRadiusMedium",
      backgroundColor: "tokens.colorBrandBackground",
      color: "tokens.colorNeutralForegroundOnBrand",
      fontWeight: "tokens.fontWeightSemibold",
      cursor: "pointer",
    });
    expect(slotOf(send, ":hover")).toMatchObject({
      backgroundColor: "tokens.colorBrandBackgroundHover",
    });
    expect(slotOf(send, ":active")).toMatchObject({
      backgroundColor: "tokens.colorBrandBackgroundPressed",
    });
    expect(slotOf(send, ":disabled")).toMatchObject({
      border: "1px solid tokens.colorNeutralStrokeDisabled",
      backgroundColor: "tokens.colorNeutralBackgroundDisabled",
      color: "tokens.colorNeutralForeground3",
      cursor: "not-allowed",
      transitionProperty: "none",
    });
    expect(slotOf(composer, "icon")).toMatchObject({ width: "20px", height: "20px" });
  });
});
