import { makeStyles, tokens } from "@fluentui/react-components";

/** Creates Griffel classes for the inquiry entry of a card. */
export const useInquiryEntryStyles = makeStyles({
  button: {
    minWidth: "auto",
    justifyContent: "flex-start",
    paddingTop: "5px",
    paddingRight: "8px",
    paddingBottom: "5px",
    paddingLeft: "8px",
    ":hover": {
      color: tokens.colorNeutralForeground2,
    },
  },
});
