import { makeStyles, tokens } from "@fluentui/react-components";

/** Creates Griffel classes for the answer of one turn. */
export const useInquiryAnswerStyles = makeStyles({
  answer: {
    margin: 0,
    minWidth: 0,
  },
  citation: {
    position: "relative",
    display: "inline-block",
    minWidth: 0,
    minHeight: 0,
    height: "auto",
    margin: 0,
    padding: 0,
    border: 0,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: "transparent",
    color: tokens.colorBrandForeground2,
    fontFamily: "inherit",
    fontSize: "inherit",
    fontWeight: tokens.fontWeightSemibold,
    lineHeight: "inherit",
    textDecorationLine: "underline",
    textUnderlineOffset: "2px",
    verticalAlign: "baseline",
    cursor: "pointer",
    ":hover": {
      backgroundColor: tokens.colorBrandBackground2,
    },
    ":focus-visible": {
      outlineColor: tokens.colorBrandStroke1,
      outlineWidth: "2px",
      outlineStyle: "solid",
      outlineOffset: "2px",
    },
    "::after": {
      position: "absolute",
      top: "-6px",
      right: "-4px",
      bottom: "-6px",
      left: "-4px",
      content: '""',
    },
  },
});
