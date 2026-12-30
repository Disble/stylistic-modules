import { makeStyles, tokens } from "@fluentui/react-components";

/** Shared style for keyboard focus inside this component. */
const FOCUS_VISIBLE = {
  outlineStyle: "solid",
  outlineWidth: "2px",
  outlineColor: tokens.colorStrokeFocus2,
  outlineOffset: "1px",
} as const;

/** Shared base style for the panel's native buttons. */
const BUTTON_BASE = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "6px",
  boxSizing: "border-box",
  minHeight: "32px",
  border: "1px solid transparent",
  borderRadius: tokens.borderRadiusMedium,
  backgroundColor: tokens.colorNeutralBackground1,
  fontFamily: "inherit",
  fontSize: tokens.fontSizeBase300,
  lineHeight: tokens.lineHeightBase300,
  fontWeight: tokens.fontWeightSemibold,
  cursor: "pointer",
  transitionProperty: "background-color",
  transitionDuration: tokens.durationFaster,
  transitionTimingFunction: tokens.curveEasyEase,
  ":hover": {
    backgroundColor: tokens.colorNeutralBackground1Hover,
  },
  ":active": {
    backgroundColor: tokens.colorNeutralBackground1Pressed,
  },
  ":focus-visible": FOCUS_VISIBLE,
  "@media (prefers-reduced-motion: reduce)": {
    transitionProperty: "none",
  },
} as const;

/** Creates Griffel classes for the full-pane inquiry. */
export const useInquiryPanelStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    boxSizing: "border-box",
    height: "100%",
    minWidth: 0,
    minHeight: 0,
  },
  header: {
    flexShrink: 0,
    boxSizing: "border-box",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)",
    alignItems: "center",
    paddingTop: "8px",
    paddingRight: "8px",
    paddingBottom: "8px",
    paddingLeft: "8px",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: tokens.colorNeutralStroke2,
  },
  back: {
    ...BUTTON_BASE,
    width: "32px",
    flex: "none",
    paddingTop: "5px",
    paddingRight: "5px",
    paddingBottom: "5px",
    paddingLeft: "5px",
    border: "1px solid transparent",
    color: tokens.colorNeutralForeground2,
    ":hover": {
      backgroundColor: tokens.colorNeutralBackground1Hover,
      color: tokens.colorNeutralForeground2,
    },
    ":active": {
      backgroundColor: tokens.colorNeutralBackground1Pressed,
    },
  },
  icon: {
    width: "20px",
    height: "20px",
    flexShrink: 0,
  },
  title: {
    margin: 0,
    textAlign: "center",
    fontSize: tokens.fontSizeBase400,
    lineHeight: tokens.lineHeightBase400,
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground1,
  },
  body: {
    flex: "1 0 max(128px, 25%)",
    minHeight: 0,
    overflowY: "auto",
    boxSizing: "border-box",
    paddingTop: "16px",
    paddingRight: "16px",
    paddingBottom: "16px",
    paddingLeft: "16px",
    ":focus-visible": {
      outlineStyle: "solid",
      outlineWidth: "2px",
      outlineColor: tokens.colorStrokeFocus2,
      outlineOffset: "-2px",
    },
  },
  log: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    alignContent: "start",
    rowGap: "16px",
    overflowWrap: "anywhere",
    ":empty": {
      display: "none",
    },
  },
  mine: {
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
  permission: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    rowGap: "8px",
    width: "100%",
    minWidth: 0,
  },
  permissionQuestion: {
    margin: 0,
  },
  permissionActions: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "4px",
  },
  permissionAction: {
    ...BUTTON_BASE,
    paddingTop: "5px",
    paddingRight: "12px",
    paddingBottom: "5px",
    paddingLeft: "12px",
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    color: tokens.colorNeutralForeground1,
    ":hover": {
      backgroundColor: tokens.colorNeutralBackground1Hover,
      color: tokens.colorNeutralForeground1,
    },
    ":active": {
      backgroundColor: tokens.colorNeutralBackground1Pressed,
    },
  },
  webNote: {
    margin: 0,
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
    color: tokens.colorNeutralForeground3,
  },
});
