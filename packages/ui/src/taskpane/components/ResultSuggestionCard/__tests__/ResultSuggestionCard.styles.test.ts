import { describe, expect, it, vi } from "vitest";

vi.mock("@fluentui/react-components", () => ({
  makeStyles: (styles: Record<string, unknown>) => () => styles,
  tokens: new Proxy({}, { get: (_target, key) => `tokens.${String(key)}` }),
}));

import { useInquiryAlternativesStyles } from "../../InquiryAlternatives/InquiryAlternatives.styles";
import { useInquiryEntryStyles } from "../../InquiryEntry/InquiryEntry.styles";
import { useResultSuggestionCardStyles } from "../ResultSuggestionCard.styles";

/** A mocked style map keyed by slot name. */
type StyleMap = Record<string, Record<string, unknown>>;

/** Returns one slot of a mocked style hook as a plain record. */
function slotOf(styles: unknown, slot: string): Record<string, unknown> {
  const value = (styles as StyleMap)[slot];
  if (!value) throw new Error(`Missing style slot: ${slot}`);
  return value;
}

describe("proposal update styles", () => {
  it("matches the approved CSS for changed, field, edit actions, more row and use alternative", () => {
    const card = useResultSuggestionCardStyles() as unknown as StyleMap;
    const alternatives = useInquiryAlternativesStyles() as unknown as StyleMap;
    const entry = useInquiryEntryStyles() as unknown as StyleMap;
    expect(slotOf(card, "changed")).toMatchObject({
      display: "grid",
      justifyItems: "start",
      rowGap: "2px",
    });
    expect(slotOf(card, "changedButton")).toMatchObject({
      marginLeft: "-5px",
      paddingTop: "5px",
      paddingRight: "5px",
      paddingBottom: "5px",
      paddingLeft: "5px",
    });
    expect(slotOf(card, "small")).toMatchObject({
      fontSize: "tokens.fontSizeBase200",
      lineHeight: "tokens.lineHeightBase200",
      color: "tokens.colorNeutralForeground3",
    });
    expect(slotOf(card, "field")).toMatchObject({ display: "grid", rowGap: "4px" });
    expect(slotOf(card, "fieldLabel")).toMatchObject({
      fontSize: "tokens.fontSizeBase200",
      fontWeight: "tokens.fontWeightSemibold",
    });
    expect(slotOf(card, "fieldInput")).toMatchObject({
      display: "block",
      width: "100%",
      paddingTop: "6px",
      paddingRight: "10px",
      paddingBottom: "6px",
      paddingLeft: "10px",
      border: "1px solid tokens.colorNeutralStroke1",
      borderBottomColor: "tokens.colorNeutralStrokeAccessible",
      borderRadius: "tokens.borderRadiusMedium",
      backgroundColor: "tokens.colorNeutralBackground1",
      resize: "vertical",
    });
    expect(slotOf(card, "editActions")).toMatchObject({
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "4px",
      marginTop: "4px",
    });
    expect(slotOf(card, "cancelButton")).toMatchObject({ minWidth: "auto" });
    expect(slotOf(card, "more")).toMatchObject({
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "4px",
      marginTop: 0,
      marginRight: 0,
      marginBottom: "-4px",
      marginLeft: "-8px",
    });
    expect(slotOf(card, "moreButton")).toMatchObject({
      minWidth: "auto",
      justifyContent: "flex-start",
      paddingTop: "5px",
      paddingRight: "8px",
      paddingBottom: "5px",
      paddingLeft: "8px",
    });
    expect(slotOf(slotOf(card, "changedButton"), ":hover")).toMatchObject({
      color: "tokens.colorNeutralForeground2",
    });
    expect(slotOf(slotOf(card, "moreButton"), ":hover")).toMatchObject({
      color: "tokens.colorNeutralForeground2",
    });
    expect(slotOf(slotOf(card, "saveButton"), ":disabled")).toMatchObject({
      border: "1px solid tokens.colorNeutralStrokeDisabled",
      backgroundColor: "tokens.colorNeutralBackgroundDisabled",
      color: "tokens.colorNeutralForeground3",
      transitionProperty: "none",
    });
    expect(slotOf(entry, "button")).toMatchObject({
      minWidth: "auto",
      justifyContent: "flex-start",
      paddingTop: "5px",
      paddingRight: "8px",
      paddingBottom: "5px",
      paddingLeft: "8px",
    });
    expect(slotOf(slotOf(entry, "button"), ":hover")).toMatchObject({
      color: "tokens.colorNeutralForeground2",
    });
    expect(slotOf(alternatives, "use")).toMatchObject({
      display: "inline-flex",
      width: "100%",
      minHeight: "32px",
      paddingTop: "5px",
      paddingRight: "12px",
      paddingBottom: "5px",
      paddingLeft: "12px",
      border: "1px solid tokens.colorNeutralStroke1",
      borderRadius: "tokens.borderRadiusMedium",
      backgroundColor: "tokens.colorNeutralBackground1",
      fontWeight: "tokens.fontWeightSemibold",
      cursor: "pointer",
    });
    expect(slotOf(alternatives, "note")).toMatchObject({
      margin: 0,
      fontSize: "tokens.fontSizeBase200",
      color: "tokens.colorNeutralForeground3",
    });
  });

  it("keeps each absolutely positioned hidden child inside a positioned ancestor", () => {
    const card = useResultSuggestionCardStyles() as unknown as StyleMap;
    const alternatives = useInquiryAlternativesStyles() as unknown as StyleMap;

    expect(slotOf(card, "sr")).toMatchObject({ position: "absolute" });
    expect(slotOf(card, "root")).toMatchObject({ position: "relative" });
    expect(slotOf(alternatives, "srOnly")).toMatchObject({ position: "absolute" });
    expect(slotOf(alternatives, "diffText")).toMatchObject({ position: "relative" });
  });
});
