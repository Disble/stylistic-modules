import type { AppContext } from '../app/app.types'
import type { InquiryEntry } from './inquiryActions.types'

/** Entries made in this pane, so tearing it down stops every live-step poll and running-time timer. */
export const LIVE_INQUIRY_ENTRIES: InquiryEntry[] = []

/** How long the pane waits before asking the hub again when it had no answer. */
export const INQUIRY_RETRY_MS = 5000

/** The pending retry timer and the pane that owns the latest check. */
export const INQUIRY_RETRY: { timer?: ReturnType<typeof setTimeout>; context?: AppContext } = {}
