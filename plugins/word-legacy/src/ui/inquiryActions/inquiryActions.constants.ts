import type { InquiryEntry } from './inquiryActions.types'

/** Entries made in this pane, so tearing it down stops every live-step poll and running-time timer. */
export const LIVE_INQUIRY_ENTRIES: InquiryEntry[] = []
