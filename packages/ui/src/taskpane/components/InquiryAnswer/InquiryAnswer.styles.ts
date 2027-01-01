import { makeStyles, tokens } from "@fluentui/react-components";

/** Shared style for keyboard focus inside this component. */
const FOCUS_VISIBLE = {
  outlineStyle: "solid",
  outlineWidth: "2px",
  outlineColor: tokens.colorStrokeFocus2,
  outlineOffset: "1px",
} as const;

/** Creates Griffel classes for the answer of one turn. */
export const useInquiryAnswerStyles = makeStyles({
  answer: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    rowGap: "8px",
    justifyItems: "start",
    margin: 0,
    minWidth: 0,
    boxSizing: "border-box",
    color: tokens.colorNeutralForeground1,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightRegular,
  },
  answerHead: {
    display: "grid",
    gridTemplateColumns: "26px minmax(0, 1fr)",
    columnGap: "8px",
    width: "100%",
    boxSizing: "border-box",
  },
  avatar: {
    display: "grid",
    alignItems: "center",
    justifyItems: "center",
    width: "26px",
    height: "26px",
    borderRadius: "50%",
    backgroundColor: tokens.colorBrandBackground2,
    color: tokens.colorBrandForeground2,
    boxSizing: "border-box",
  },
  cited: {
    margin: 0,
    lineHeight: tokens.lineHeightBase400,
  },
  citedPlain: {
    lineHeight: tokens.lineHeightBase300,
  },
  claim: {
    display: "inline",
  },
  claimSelected: {
    backgroundColor: tokens.colorBrandBackground2,
    boxDecorationBreak: "clone",
    WebkitBoxDecorationBreak: "clone",
  },
  keep: {
    whiteSpace: "nowrap",
  },
  citation: {
    position: "relative",
    display: "inline-block",
    boxSizing: "border-box",
    paddingTop: 0,
    paddingRight: "1px",
    paddingBottom: 0,
    paddingLeft: "1px",
    marginLeft: "3px",
    border: "0",
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: "transparent",
    color: tokens.colorBrandForeground2,
    fontFamily: "inherit",
    fontSize: tokens.fontSizeBase200,
    lineHeight: "18px",
    fontWeight: tokens.fontWeightSemibold,
    textDecorationLine: "underline",
    textUnderlineOffset: "2px",
    cursor: "pointer",
    ":focus-visible": FOCUS_VISIBLE,
    "::after": {
      position: "absolute",
      top: "-4px",
      right: 0,
      bottom: "-4px",
      left: 0,
      content: '""',
    },
  },
  citationHover: {
    ":hover": {
      backgroundColor: tokens.colorBrandBackground2,
      color: tokens.colorBrandForeground2,
    },
  },
  citationSelected: {
    backgroundColor: tokens.colorBrandBackground,
    color: tokens.colorNeutralForegroundOnBrand,
  },
  declinedLine: {
    display: "grid",
    gridTemplateColumns: "12px minmax(0, auto)",
    alignItems: "center",
    gap: "6px",
    minHeight: "24px",
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
  },
  declinedIcon: {
    width: "12px",
    height: "12px",
    color: tokens.colorNeutralForeground3,
  },
});
