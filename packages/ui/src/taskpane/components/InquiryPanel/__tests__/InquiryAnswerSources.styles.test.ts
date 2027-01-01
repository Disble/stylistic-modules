import { describe, expect, it, vi } from "vitest";

vi.mock("@fluentui/react-components", () => ({
  makeStyles: (styles: Record<string, unknown>) => () => styles,
  tokens: new Proxy({}, { get: (_target, key) => `tokens.${String(key)}` }),
}));

import { useInquiryAnswerStyles } from "../../InquiryAnswer/InquiryAnswer.styles";
import { useInquirySourcesStyles } from "../../InquirySources/InquirySources.styles";
import { useInquiryTurnStyles } from "../../InquiryTurn/InquiryTurn.styles";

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

describe("inquiry answer and sources styles", () => {
  it("draws the answer grid, avatar, cited lines, claims and citations with selected states", () => {
    const answer = useInquiryAnswerStyles() as unknown as StyleMap;
    const root = slotOf(answer, "answer");
    const head = slotOf(answer, "answerHead");
    const avatar = slotOf(answer, "avatar");
    const cited = slotOf(answer, "cited");
    const citedPlain = slotOf(answer, "citedPlain");
    const keep = slotOf(answer, "keep");
    const citation = slotOf(answer, "citation");
    const citationSelected = slotOf(answer, "citationSelected");

    expect(root).toMatchObject({
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr)",
      rowGap: "8px",
      justifyItems: "start",
      margin: 0,
      color: "tokens.colorNeutralForeground1",
      fontSize: "tokens.fontSizeBase300",
    });
    expect(head).toMatchObject({
      display: "grid",
      gridTemplateColumns: "26px minmax(0, 1fr)",
      columnGap: "8px",
      width: "100%",
    });
    expect(avatar).toMatchObject({
      display: "grid",
      alignItems: "center",
      justifyItems: "center",
      width: "26px",
      height: "26px",
      borderRadius: "50%",
      backgroundColor: "tokens.colorBrandBackground2",
      color: "tokens.colorBrandForeground2",
    });
    expect(cited).toMatchObject({ margin: 0, lineHeight: "tokens.lineHeightBase400" });
    expect(citedPlain).toMatchObject({ lineHeight: "tokens.lineHeightBase300" });
    expect(keep).toMatchObject({ whiteSpace: "nowrap" });
    expect(slotOf(answer, "claimSelected")).toMatchObject({
      backgroundColor: "tokens.colorBrandBackground2",
      boxDecorationBreak: "clone",
    });
    expect(citation).toMatchObject({
      position: "relative",
      display: "inline-block",
      paddingTop: 0,
      paddingRight: "1px",
      paddingBottom: 0,
      paddingLeft: "1px",
      marginLeft: "3px",
      border: "0",
      borderRadius: "tokens.borderRadiusMedium",
      backgroundColor: "transparent",
      color: "tokens.colorBrandForeground2",
      fontSize: "tokens.fontSizeBase200",
      lineHeight: "18px",
      fontWeight: "tokens.fontWeightSemibold",
      textDecorationLine: "underline",
      textUnderlineOffset: "2px",
      cursor: "pointer",
    });
    expect(citation.minWidth).toBeUndefined();
    expect(slotOf(citation, "::after")).toMatchObject({
      position: "absolute",
      top: "-4px",
      right: 0,
      bottom: "-4px",
      left: 0,
    });
    expect(slotOf(answer, "citationHover")).toMatchObject({
      ":hover": {
        backgroundColor: "tokens.colorBrandBackground2",
        color: "tokens.colorBrandForeground2",
      },
    });
    expect(citationSelected).toMatchObject({
      backgroundColor: "tokens.colorBrandBackground",
      color: "tokens.colorNeutralForegroundOnBrand",
    });
  });

  it("draws sources with the 44px toggle, 8px items, selected border and buttons", () => {
    const sources = useInquirySourcesStyles() as unknown as StyleMap;
    const root = slotOf(sources, "sources");
    const toggle = slotOf(sources, "toggle");
    const list = slotOf(sources, "sourceList");
    const source = slotOf(sources, "source");
    const selected = slotOf(sources, "sourceSelected");
    const number = slotOf(sources, "sourceNumber");
    const title = slotOf(sources, "sourceTitle");
    const small = slotOf(sources, "sourceSmall");
    const excerpt = slotOf(sources, "sourceExcerpt");
    const button = slotOf(sources, "sourceButton");
    const subtleButton = slotOf(sources, "sourceButtonSubtle");

    expect(root).toMatchObject({
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr)",
      rowGap: "4px",
      width: "100%",
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "tokens.colorNeutralStroke2",
      borderBottomWidth: "1px",
      borderBottomStyle: "solid",
      borderBottomColor: "tokens.colorNeutralStroke2",
    });
    expect(toggle).toMatchObject({
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      boxSizing: "border-box",
      width: "100%",
      minHeight: "44px",
      paddingTop: "6px",
      paddingRight: "8px",
      paddingBottom: "6px",
      paddingLeft: "8px",
      border: "0",
      backgroundColor: "transparent",
      color: "tokens.colorNeutralForeground1",
      fontWeight: "tokens.fontWeightSemibold",
      textAlign: "left",
      cursor: "pointer",
    });
    expect(slotOf(toggle, ":hover")).toMatchObject({
      backgroundColor: "tokens.colorNeutralBackground1Hover",
      color: "tokens.colorNeutralForeground1",
    });
    expect(slotOf(toggle, ":focus-visible")).toMatchObject({ outlineOffset: "-2px" });
    expect(slotOf(sources, "toggleIconClosed")).toMatchObject({ transform: "rotate(180deg)" });
    expect(list).toMatchObject({
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr)",
      rowGap: "4px",
      margin: 0,
      paddingTop: 0,
      paddingRight: 0,
      paddingBottom: "8px",
      paddingLeft: 0,
      listStyle: "none",
    });
    expect(source).toMatchObject({
      display: "grid",
      gridTemplateColumns: "24px minmax(0, 1fr)",
      gap: "4px",
      paddingTop: "8px",
      paddingRight: "8px",
      paddingBottom: "8px",
      paddingLeft: "8px",
      border: "1px solid transparent",
      borderRadius: "tokens.borderRadiusMedium",
    });
    expect(selected).toMatchObject({
      border: "1px solid tokens.colorBrandStroke1",
      backgroundColor: "tokens.colorBrandBackground2",
    });
    expect(slotOf(sources, "sourceSmallSelected")).toMatchObject({
      color: "tokens.colorNeutralForeground2",
    });
    expect(excerpt).toMatchObject({
      margin: 0,
      fontSize: "tokens.fontSizeBase300",
      lineHeight: "tokens.lineHeightBase300",
      color: "tokens.colorNeutralForeground1",
    });
    expect(number).toMatchObject({
      fontWeight: "tokens.fontWeightSemibold",
      color: "tokens.colorBrandForeground2",
    });
    expect(title).toMatchObject({ fontWeight: "tokens.fontWeightSemibold" });
    expect(small).toMatchObject({
      fontSize: "tokens.fontSizeBase200",
      lineHeight: "tokens.lineHeightBase200",
      color: "tokens.colorNeutralForeground3",
    });
    expect(button).toMatchObject({
      boxSizing: "border-box",
      minHeight: "32px",
      paddingTop: "5px",
      paddingRight: "8px",
      paddingBottom: "5px",
      paddingLeft: "8px",
      border: "1px solid tokens.colorNeutralStroke1",
      borderRadius: "tokens.borderRadiusMedium",
      backgroundColor: "tokens.colorNeutralBackground1",
      color: "tokens.colorNeutralForeground1",
      fontWeight: "tokens.fontWeightSemibold",
      transitionProperty: "background-color",
      transitionDuration: "tokens.durationFaster",
      transitionTimingFunction: "tokens.curveEasyEase",
    });
    expect(subtleButton).toMatchObject({
      border: "1px solid transparent",
      backgroundColor: "transparent",
      color: "tokens.colorNeutralForeground2",
    });
    expect(slotOf(subtleButton, ":hover")).toMatchObject({
      backgroundColor: "tokens.colorNeutralBackground1Hover",
    });
    expect(slotOf(sources, "sourceActions")).toMatchObject({ display: "flex", gap: "4px" });
  });

  it("draws the question bubble in the turn with pre-wrapped text and an 8px scroll margin", () => {
    const turn = useInquiryTurnStyles() as unknown as StyleMap;
    expect(slotOf(turn, "question")).toMatchObject({
      justifySelf: "end",
      maxWidth: "88%",
      paddingTop: "8px",
      paddingRight: "12px",
      paddingBottom: "8px",
      paddingLeft: "12px",
      borderRadius: "tokens.borderRadiusXLarge",
      backgroundColor: "tokens.colorBrandBackground2",
      whiteSpace: "pre-wrap",
      scrollMarginTop: "8px",
    });
  });
});
