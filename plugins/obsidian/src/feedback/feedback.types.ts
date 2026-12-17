/** Tells the hub what the author did with a suggestion; never throws and never waits. */
export type SendFeedback = (suggestionId: string, action: 'accept' | 'reject', comment: string | undefined) => void
