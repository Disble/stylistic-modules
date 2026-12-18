import type { Seen } from './paneFeed.types'

/** What the feed has seen before the first change: nothing. */
export const NOTHING_SEEN: Seen = { busy: false, message: undefined, failure: undefined, tokenMissing: false, selection: undefined }
