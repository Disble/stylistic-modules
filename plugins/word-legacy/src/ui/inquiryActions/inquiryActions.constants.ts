import type { InquirySession } from '@stylistic/core'

/** Sessions made in this pane, so tearing it down stops every live-step poll. */
export const LIVE_INQUIRY_SESSIONS: InquirySession[] = []
