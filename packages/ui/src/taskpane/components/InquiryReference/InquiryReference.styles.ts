import { makeStyles, tokens } from "@fluentui/react-components";

/** Creates Griffel classes for the foldable card reference. */
export const useInquiryReferenceStyles = makeStyles({
  root: {
    flexShrink: 0,
    paddingBottom: tokens.spacingVerticalS,
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: tokens.colorNeutralStroke2,
  },
  toggle: {
    width: "100%",
    justifyContent: "space-between",
    paddingLeft: 0,
    paddingRight: 0,
  },
  rows: {
    display: "grid",
    // Lets a folded text shrink to its ellipsis instead of widening the pane.
    gridTemplateColumns: "minmax(0, 1fr)",
    rowGap: tokens.spacingVerticalXS,
    maxHeight: "40vh",
    margin: 0,
    overflowY: "auto",
    overflowWrap: "anywhere",
  },
  folded: {
    overflowX: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  label: {
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
  },
  text: {
    margin: 0,
    color: tokens.colorNeutralForeground1,
  },
});
