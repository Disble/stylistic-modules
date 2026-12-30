import { describe, expect, it, vi } from "vitest";

vi.mock("@fluentui/react-components", () => ({
  makeStyles: (styles: Record<string, unknown>) => () => styles,
  tokens: new Proxy({}, { get: (_target, key) => `tokens.${String(key)}` }),
}));

import { useInquiryActivityStyles } from "../../InquiryActivity/InquiryActivity.styles";
import { useInquiryReferenceStyles } from "../../InquiryReference/InquiryReference.styles";
import { useResultSuggestionCardStyles } from "../../ResultSuggestionCard/ResultSuggestionCard.styles";
import { useInquiryPanelStyles } from "../InquiryPanel.styles";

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

describe("inquiry panel styles", () => {
  it("makes the pane and its fixed header, reference, scrolling body and composer fill the height", () => {
    const panel = useInquiryPanelStyles() as unknown as StyleMap;
    const root = slotOf(panel, "root");
    const header = slotOf(panel, "header");
    const title = slotOf(panel, "title");
    const body = slotOf(panel, "body");
    const log = slotOf(panel, "log");

    expect(root).toMatchObject({
      boxSizing: "border-box",
      display: "flex",
      flexDirection: "column",
      height: "100%",
      minHeight: 0,
      minWidth: 0,
    });
    expect(header).toMatchObject({
      gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)",
      alignItems: "center",
      flexShrink: 0,
      paddingTop: "8px",
      paddingRight: "8px",
      paddingBottom: "8px",
      paddingLeft: "8px",
      borderBottomWidth: "1px",
      borderBottomStyle: "solid",
      borderBottomColor: "tokens.colorNeutralStroke2",
    });
    expect(title).toMatchObject({
      margin: 0,
      textAlign: "center",
      fontSize: "tokens.fontSizeBase400",
      lineHeight: "tokens.lineHeightBase400",
      fontWeight: "tokens.fontWeightSemibold",
      color: "tokens.colorNeutralForeground1",
    });
    expect(body).toMatchObject({
      flex: "1 0 max(128px, 25%)",
      minHeight: 0,
      overflowY: "auto",
      paddingTop: "16px",
      paddingRight: "16px",
      paddingBottom: "16px",
      paddingLeft: "16px",
    });
    expect(slotOf(body, ":focus-visible")).toMatchObject({ outlineOffset: "-2px" });
    expect(log).toMatchObject({
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr)",
      alignContent: "start",
      rowGap: "16px",
      overflowWrap: "anywhere",
    });
    expect(slotOf(log, ":empty")).toMatchObject({ display: "none" });
  });

  it("draws the back button, question bubble and web permission with the approved values", () => {
    const panel = useInquiryPanelStyles() as unknown as StyleMap;
    const back = slotOf(panel, "back");
    const icon = slotOf(panel, "icon");
    const question = slotOf(panel, "mine");
    const permission = slotOf(panel, "permission");
    const actions = slotOf(panel, "permissionActions");
    const action = slotOf(panel, "permissionAction");

    expect(back).toMatchObject({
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
      border: "1px solid transparent",
      borderRadius: "tokens.borderRadiusMedium",
      backgroundColor: "tokens.colorNeutralBackground1",
      color: "tokens.colorNeutralForeground2",
      fontFamily: "inherit",
      fontSize: "tokens.fontSizeBase300",
      lineHeight: "tokens.lineHeightBase300",
      fontWeight: "tokens.fontWeightSemibold",
      cursor: "pointer",
      flex: "none",
      transitionProperty: "background-color",
      transitionDuration: "tokens.durationFaster",
      transitionTimingFunction: "tokens.curveEasyEase",
    });
    expect(slotOf(back, ":hover")).toMatchObject({
      backgroundColor: "tokens.colorNeutralBackground1Hover",
      color: "tokens.colorNeutralForeground2",
    });
    expect(slotOf(back, ":active")).toMatchObject({
      backgroundColor: "tokens.colorNeutralBackground1Pressed",
    });
    expect(slotOf(back, ":focus-visible")).toMatchObject({
      outlineStyle: "solid",
      outlineWidth: "2px",
      outlineColor: "tokens.colorStrokeFocus2",
      outlineOffset: "1px",
    });
    expect(slotOf(back, "@media (prefers-reduced-motion: reduce)")).toMatchObject({
      transitionProperty: "none",
    });
    expect(icon).toMatchObject({ width: "20px", height: "20px", flexShrink: 0 });
    expect(question).toMatchObject({
      justifySelf: "end",
      maxWidth: "88%",
      margin: 0,
      boxSizing: "border-box",
      paddingTop: "8px",
      paddingRight: "12px",
      paddingBottom: "8px",
      paddingLeft: "12px",
      borderRadius: "tokens.borderRadiusXLarge",
      backgroundColor: "tokens.colorBrandBackground2",
      whiteSpace: "pre-wrap",
      fontSize: "tokens.fontSizeBase300",
      lineHeight: "tokens.lineHeightBase300",
      color: "tokens.colorNeutralForeground1",
      scrollMarginTop: "8px",
    });
    expect(permission).toMatchObject({
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr)",
      rowGap: "8px",
      width: "100%",
      minWidth: 0,
    });
    expect(actions).toMatchObject({
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "4px",
    });
    expect(action).toMatchObject({
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "6px",
      boxSizing: "border-box",
      minHeight: "32px",
      paddingTop: "5px",
      paddingRight: "12px",
      paddingBottom: "5px",
      paddingLeft: "12px",
      border: "1px solid tokens.colorNeutralStroke1",
      borderRadius: "tokens.borderRadiusMedium",
      backgroundColor: "tokens.colorNeutralBackground1",
      color: "tokens.colorNeutralForeground1",
      fontWeight: "tokens.fontWeightSemibold",
      cursor: "pointer",
    });
    expect(slotOf(action, ":hover")).toMatchObject({
      backgroundColor: "tokens.colorNeutralBackground1Hover",
    });
    expect(slotOf(action, ":active")).toMatchObject({
      backgroundColor: "tokens.colorNeutralBackground1Pressed",
    });
  });

  it("draws the foldable reference with its 44px toggle, folded red and green lines and unclipped detail", () => {
    const reference = useInquiryReferenceStyles() as unknown as StyleMap;
    const root = slotOf(reference, "root");
    const toggle = slotOf(reference, "toggle");
    const icon = slotOf(reference, "toggleIcon");
    const closedIcon = slotOf(reference, "toggleIconClosed");
    const title = slotOf(reference, "title");
    const group = slotOf(reference, "group");
    const fieldLabel = slotOf(reference, "fieldLabel");
    const original = slotOf(reference, "original");
    const proposal = slotOf(reference, "proposal");
    const justification = slotOf(reference, "justification");
    const detail = slotOf(reference, "detail");

    expect(root).toMatchObject({
      flex: "0 1 auto",
      minHeight: "45px",
      display: "flex",
      flexDirection: "column",
      borderBottomWidth: "1px",
      borderBottomStyle: "solid",
      borderBottomColor: "tokens.colorNeutralStroke2",
      backgroundColor: "tokens.colorNeutralBackground2",
      overflowWrap: "anywhere",
    });
    expect(toggle).toMatchObject({
      display: "flex",
      alignItems: "center",
      gap: "8px",
      boxSizing: "border-box",
      width: "100%",
      minHeight: "44px",
      paddingTop: "6px",
      paddingRight: "12px",
      paddingBottom: "6px",
      paddingLeft: "16px",
      border: "0",
      backgroundColor: "transparent",
      textAlign: "left",
      cursor: "pointer",
      fontFamily: "inherit",
      fontSize: "tokens.fontSizeBase300",
      lineHeight: "tokens.lineHeightBase300",
      color: "tokens.colorNeutralForeground1",
    });
    expect(slotOf(toggle, ":hover")).toMatchObject({
      backgroundColor: "tokens.colorNeutralBackground1Hover",
      color: "tokens.colorNeutralForeground1",
    });
    expect(slotOf(toggle, ":focus-visible")).toMatchObject({ outlineOffset: "-2px" });
    expect(icon).toMatchObject({
      marginLeft: "auto",
      width: "20px",
      height: "20px",
      color: "tokens.colorNeutralForeground2",
    });
    expect(closedIcon).toMatchObject({ transform: "rotate(180deg)" });
    expect(title).toMatchObject({
      margin: 0,
      flex: "none",
      fontSize: "tokens.fontSizeBase200",
      lineHeight: "tokens.lineHeightBase200",
      fontWeight: "tokens.fontWeightSemibold",
      color: "tokens.colorNeutralForeground3",
    });
    expect(group).toMatchObject({
      fontSize: "tokens.fontSizeBase300",
      lineHeight: "tokens.lineHeightBase300",
      fontWeight: "tokens.fontWeightRegular",
    });
    expect(fieldLabel).toMatchObject({
      margin: 0,
      fontSize: "tokens.fontSizeBase200",
      lineHeight: "tokens.lineHeightBase200",
      fontWeight: "tokens.fontWeightRegular",
      color: "tokens.colorNeutralForeground3",
    });
    expect(original).toMatchObject({
      fontWeight: "tokens.fontWeightRegular",
      color: "tokens.colorPaletteRedForeground1",
    });
    expect(proposal).toMatchObject({
      fontWeight: "tokens.fontWeightSemibold",
      color: "tokens.colorPaletteGreenForeground1",
    });
    expect(justification).toMatchObject({
      margin: 0,
      fontSize: "tokens.fontSizeBase300",
      lineHeight: "tokens.lineHeightBase300",
      fontWeight: "tokens.fontWeightRegular",
      color: "tokens.colorNeutralForeground2",
    });
    expect(slotOf(reference, "foldedLine")).toMatchObject({
      overflowX: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    });
    expect(detail).toMatchObject({
      display: "grid",
      alignContent: "start",
      rowGap: "8px",
      minHeight: 0,
      paddingTop: 0,
      paddingRight: "16px",
      paddingBottom: "12px",
      paddingLeft: "16px",
      overflowY: "auto",
    });
    expect(slotOf(reference, "srOnly")).toMatchObject({
      position: "absolute",
      width: "1px",
      height: "1px",
      overflow: "hidden",
      clipPath: "inset(50%)",
      whiteSpace: "nowrap",
    });
  });

  it("keeps the card severity offset and centers it only inside the inquiry reference", () => {
    const cardStyles = useResultSuggestionCardStyles() as unknown as StyleMap;
    const referenceStyles = useInquiryReferenceStyles() as unknown as StyleMap;

    expect(slotOf(cardStyles, "severityLabel")).toMatchObject({
      position: "relative",
      bottom: "2px",
    });
    expect(slotOf(referenceStyles, "severityLabel")).toMatchObject({
      position: "relative",
      bottom: "0",
      fontWeight: "tokens.fontWeightRegular",
    });
    expect(slotOf(cardStyles, "severityIndicator")).toMatchObject({ alignItems: "center" });
    expect(slotOf(cardStyles, "categoryPillBase")).toMatchObject({ alignItems: "center" });
    expect(slotOf(cardStyles, "categoryPillBase").boxSizing).toBeUndefined();
    expect(slotOf(referenceStyles, "categoryPill")).toMatchObject({
      boxSizing: "border-box",
      display: "inline-flex",
      alignItems: "center",
      height: "20px",
      minHeight: 0,
      paddingTop: "1px",
      paddingRight: "6px",
      paddingBottom: "1px",
      paddingLeft: "6px",
      borderTopWidth: "1px",
      borderRightWidth: "1px",
      borderBottomWidth: "1px",
      borderLeftWidth: "1px",
      borderTopLeftRadius: "tokens.borderRadiusCircular",
      borderTopRightRadius: "tokens.borderRadiusCircular",
      borderBottomLeftRadius: "tokens.borderRadiusCircular",
      borderBottomRightRadius: "tokens.borderRadiusCircular",
      fontSize: "tokens.fontSizeBase200",
      lineHeight: "tokens.lineHeightBase200",
      fontWeight: "tokens.fontWeightSemibold",
    });
  });

  it("draws activity summary, step lines, live band, detail box and turning chevrons exactly", () => {
    const activity = useInquiryActivityStyles() as unknown as StyleMap;
    const summary = slotOf(activity, "summary");
    const stepLine = slotOf(activity, "stepLine");
    const live = slotOf(activity, "live");
    const liveDot = slotOf(activity, "liveDot");
    const liveLabel = slotOf(activity, "liveLabel");
    const elapsed = slotOf(activity, "elapsed");
    const chevron = slotOf(activity, "chevron");
    const check = slotOf(activity, "check");
    const detail = slotOf(activity, "stepDetail");

    expect(summary).toMatchObject({
      minHeight: "26px",
      color: "tokens.colorNeutralForeground2",
    });
    expect(slotOf(summary, ":hover")).toMatchObject({
      backgroundColor: "transparent",
      color: "tokens.colorNeutralForeground1",
    });
    expect(stepLine).toMatchObject({
      display: "grid",
      gridTemplateColumns: "12px minmax(0, auto) auto",
      justifyContent: "start",
      alignItems: "center",
      gap: "6px",
      width: "100%",
      minHeight: "24px",
      paddingTop: "2px",
      paddingBottom: "2px",
      border: "0",
      backgroundColor: "transparent",
      color: "tokens.colorNeutralForeground3",
      fontSize: "tokens.fontSizeBase200",
      lineHeight: "tokens.lineHeightBase200",
      textAlign: "left",
      fontVariantNumeric: "tabular-nums",
    });
    expect(slotOf(activity, "steps")).toMatchObject({ paddingLeft: 0 });
    expect(slotOf(activity, "stepsIndented")).toMatchObject({ paddingLeft: "18px" });
    expect(live).toMatchObject({
      color: "tokens.colorNeutralForeground1",
      fontSize: "tokens.fontSizeBase300",
      lineHeight: "tokens.lineHeightBase300",
    });
    expect(liveDot).toMatchObject({
      justifySelf: "center",
      width: "8px",
      height: "8px",
      borderRadius: "50%",
      backgroundColor: "tokens.colorBrandBackground",
    });
    expect(liveLabel).toMatchObject({
      maskImage: "linear-gradient(100deg, rgba(0,0,0,0.65) 35%, #000000 50%, rgba(0,0,0,0.65) 65%)",
      maskSize: "250% 100%",
      maskPosition: "0 0",
      animationDuration: "1.8s",
      animationTimingFunction: "linear",
      animationIterationCount: "infinite",
    });
    expect(liveLabel.animationName).toBeDefined();
    expect(elapsed).toMatchObject({
      color: "tokens.colorNeutralForeground3",
      fontSize: "tokens.fontSizeBase200",
    });
    expect(check).toMatchObject({
      width: "12px",
      height: "12px",
      color: "tokens.colorPaletteGreenForeground1",
    });
    expect(chevron).toMatchObject({
      width: "12px",
      height: "12px",
      transitionProperty: "transform",
      transitionDuration: "tokens.durationFaster",
      transitionTimingFunction: "tokens.curveEasyEase",
    });
    expect(slotOf(activity, "chevronOpen")).toMatchObject({ transform: "rotate(90deg)" });
    expect(detail).toMatchObject({
      display: "grid",
      rowGap: "4px",
      marginTop: "2px",
      marginRight: 0,
      marginBottom: "8px",
      marginLeft: "18px",
      paddingTop: "8px",
      paddingRight: "8px",
      paddingBottom: "8px",
      paddingLeft: "8px",
      border: "1px solid tokens.colorNeutralStroke2",
      borderRadius: "tokens.borderRadiusMedium",
      backgroundColor: "tokens.colorNeutralBackground2",
      fontSize: "tokens.fontSizeBase200",
      lineHeight: "tokens.lineHeightBase200",
      color: "tokens.colorNeutralForeground2",
    });
  });
});
