import { makeStyles, tokens } from "@fluentui/react-components";

/** Creates Griffel classes for one exchange of the conversation. */
export const useInquiryTurnStyles = makeStyles({
  question: {
    justifySelf: "end",
    maxWidth: "88%",
    margin: 0,
    boxSizing: "border-box",
    paddingTop: "8px",
    paddingRight: "12px",
    paddingBottom: "8px",
    paddingLeft: "12px",
    borderRadius: tokens.borderRadiusXLarge,
    backgroundColor: tokens.colorBrandBackground2,
    whiteSpace: "pre-wrap",
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
    fontWeight: tokens.fontWeightRegular,
    color: tokens.colorNeutralForeground1,
    scrollMarginTop: "8px",
  },
  allowed: {
    margin: 0,
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
    color: tokens.colorNeutralForeground2,
    scrollMarginTop: "8px",
  },
});
