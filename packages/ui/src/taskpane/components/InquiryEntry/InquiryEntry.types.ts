/** How the cards that wait for the author open their inquiry. */
export type InquiryEntryActions = Readonly<{
  /** The card whose inquiry the author just left; its entry takes the focus back. */
  returningCardId?: string;
  onOpen: (cardId: string) => void;
  /** The entry has the focus again. */
  onReturned: () => void;
}>;

/** Props of the entry of one card. */
export type InquiryEntryProps = InquiryEntryActions & Readonly<{ cardId: string }>;
