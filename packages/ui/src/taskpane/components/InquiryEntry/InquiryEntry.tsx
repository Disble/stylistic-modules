import * as React from "react";
import { Button } from "@fluentui/react-components";
import { ChatRegular } from "@fluentui/react-icons";
import { INQUIRY_ENTRY_COPY } from "./InquiryEntry.constants";
import { useInquiryEntryStyles } from "./InquiryEntry.styles";
import type { InquiryEntryProps } from "./InquiryEntry.types";

/** Renders the button that asks about a pending suggestion without resolving it. */
export function InquiryEntry({
  cardId,
  returningCardId,
  onOpen,
  onReturned,
}: InquiryEntryProps): React.JSX.Element {
  const styles = useInquiryEntryStyles();
  const takeFocusBack = (button: HTMLElement | null): void => {
    if (button) {
      button.focus();
      onReturned();
    }
  };

  return (
    <div>
      <Button
        appearance="subtle"
        aria-label={INQUIRY_ENTRY_COPY.ariaLabel}
        className={styles.button}
        data-action="inquire"
        data-suggestion-id={cardId}
        icon={<ChatRegular aria-hidden="true" />}
        onClick={() => {
          onOpen(cardId);
        }}
        ref={returningCardId === cardId ? takeFocusBack : undefined}
        type="button"
      >
        {INQUIRY_ENTRY_COPY.label}
      </Button>
    </div>
  );
}
