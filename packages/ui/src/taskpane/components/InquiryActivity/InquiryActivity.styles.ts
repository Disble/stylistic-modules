import { makeStyles, tokens } from "@fluentui/react-components";
import { WHEN_REDUCED_MOTION } from "../../AnalysisWaitingMotion";
import { SWEEP_KEYFRAMES } from "./InquiryActivity.constants";

/** Shared style for keyboard focus inside this component. */
const FOCUS_VISIBLE = {
  outlineStyle: "solid",
  outlineWidth: "2px",
  outlineColor: tokens.colorStrokeFocus2,
  outlineOffset: "1px",
} as const;

/** Creates Griffel classes for the activity block of a turn. */
export const useInquiryActivityStyles = makeStyles({
  activity: {
    minWidth: 0,
  },
  stepLine: {
    display: "grid",
    gridTemplateColumns: "12px minmax(0, auto) auto",
    justifyContent: "start",
    alignItems: "center",
    gap: "6px",
    boxSizing: "border-box",
    width: "100%",
    minHeight: "24px",
    paddingTop: "2px",
    paddingRight: 0,
    paddingBottom: "2px",
    paddingLeft: 0,
    border: "0",
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: "transparent",
    color: tokens.colorNeutralForeground3,
    fontFamily: "inherit",
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
    fontWeight: tokens.fontWeightRegular,
    textAlign: "left",
    fontVariantNumeric: "tabular-nums",
  },
  summary: {
    minHeight: "26px",
    color: tokens.colorNeutralForeground2,
    cursor: "pointer",
    ":hover": {
      backgroundColor: "transparent",
      color: tokens.colorNeutralForeground1,
    },
    ":focus-visible": FOCUS_VISIBLE,
  },
  clickable: {
    cursor: "pointer",
    ":hover": {
      color: tokens.colorNeutralForeground1,
    },
    ":focus-visible": FOCUS_VISIBLE,
  },
  steps: {
    paddingLeft: 0,
  },
  stepsIndented: {
    paddingLeft: "18px",
  },
  live: {
    color: tokens.colorNeutralForeground1,
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
  },
  liveDot: {
    justifySelf: "center",
    width: "8px",
    height: "8px",
    borderRadius: "50%",
    backgroundColor: tokens.colorBrandBackground,
  },
  liveLabel: {
    maskImage: "linear-gradient(100deg, rgba(0,0,0,0.65) 35%, #000000 50%, rgba(0,0,0,0.65) 65%)",
    WebkitMaskImage:
      "linear-gradient(100deg, rgba(0,0,0,0.65) 35%, #000000 50%, rgba(0,0,0,0.65) 65%)",
    maskSize: "250% 100%",
    WebkitMaskSize: "250% 100%",
    maskPosition: "0 0",
    WebkitMaskPosition: "0 0",
    animationName: SWEEP_KEYFRAMES,
    animationDuration: "1.8s",
    animationTimingFunction: "linear",
    animationIterationCount: "infinite",
    ...WHEN_REDUCED_MOTION,
    "@media (prefers-reduced-motion: reduce)": {
      animationName: "none",
      transitionProperty: "none",
      maskImage: "none",
      WebkitMaskImage: "none",
    },
  },
  elapsed: {
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
  },
  check: {
    width: "12px",
    height: "12px",
    color: tokens.colorPaletteGreenForeground1,
  },
  dismiss: {
    width: "12px",
    height: "12px",
    color: tokens.colorNeutralForeground3,
  },
  plainSummary: {
    minHeight: "24px",
    color: tokens.colorNeutralForeground3,
  },
  chevron: {
    width: "12px",
    height: "12px",
    transitionProperty: "transform",
    transitionDuration: tokens.durationFaster,
    transitionTimingFunction: tokens.curveEasyEase,
    ...WHEN_REDUCED_MOTION,
  },
  chevronOpen: {
    transform: "rotate(90deg)",
  },
  stepDetail: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    rowGap: "4px",
    marginTop: "2px",
    marginRight: 0,
    marginBottom: "8px",
    marginLeft: "18px",
    paddingTop: "8px",
    paddingRight: "8px",
    paddingBottom: "8px",
    paddingLeft: "8px",
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground2,
    boxSizing: "border-box",
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
    color: tokens.colorNeutralForeground2,
  },
  detailTerm: {
    margin: 0,
    fontWeight: tokens.fontWeightSemibold,
  },
  detailValue: {
    margin: 0,
  },
});
