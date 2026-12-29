import { makeStyles, tokens } from "@fluentui/react-components";

/** Creates Griffel classes for the activity summary of a turn. */
export const useInquiryActivityStyles = makeStyles({
  activity: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  toggle: {
    width: "100%",
    minWidth: 0,
    justifyContent: "space-between",
    paddingLeft: 0,
    paddingRight: 0,
    fontWeight: tokens.fontWeightSemibold,
  },
  activityList: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    rowGap: tokens.spacingVerticalXXS,
    margin: 0,
    paddingTop: 0,
    paddingRight: 0,
    paddingBottom: tokens.spacingVerticalS,
    paddingLeft: tokens.spacingHorizontalL,
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
    overflowWrap: "anywhere",
  },
  activityError: {
    fontWeight: tokens.fontWeightSemibold,
  },
});
