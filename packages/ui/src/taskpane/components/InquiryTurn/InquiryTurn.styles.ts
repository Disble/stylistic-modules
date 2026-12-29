import { makeStyles, tokens } from "@fluentui/react-components";

/** Creates Griffel classes for one exchange of the conversation. */
export const useInquiryTurnStyles = makeStyles({
  exchange: {
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    rowGap: tokens.spacingVerticalM,
    minWidth: 0,
    overflowWrap: "anywhere",
    whiteSpace: "pre-wrap",
  },
  question: {
    alignSelf: "flex-end",
    maxWidth: "88%",
    margin: 0,
    paddingTop: tokens.spacingVerticalS,
    paddingRight: tokens.spacingHorizontalM,
    paddingBottom: tokens.spacingVerticalS,
    paddingLeft: tokens.spacingHorizontalM,
    borderTopLeftRadius: tokens.borderRadiusXLarge,
    borderTopRightRadius: tokens.borderRadiusXLarge,
    borderBottomRightRadius: tokens.borderRadiusXLarge,
    borderBottomLeftRadius: tokens.borderRadiusXLarge,
    backgroundColor: tokens.colorBrandBackground2,
  },
  allowed: {
    margin: 0,
    color: tokens.colorNeutralForeground2,
  },
});
