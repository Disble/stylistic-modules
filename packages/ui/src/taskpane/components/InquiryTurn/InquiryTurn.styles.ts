import { makeStyles, tokens } from "@fluentui/react-components";

/** Shared styles of the question bubble and the allowed-web line in a conversation. */
export const inquiryTurnBaseStyles = {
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
} as const;

/** Creates Griffel classes for one exchange of the conversation. */
export const useInquiryTurnStyles = makeStyles({
  ...inquiryTurnBaseStyles,
  skipped: {
    margin: 0,
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
    color: tokens.colorNeutralForeground3,
  },
});
