/** One comment available in the host document for rebuilding the comments part. */
export interface ProposalComment {
  id: string
  author: string
  content: string
}

/** Inputs for rebuilding a pending suggestion mark with a new proposal. */
export interface ProposalUpdateInput {
  wrapperTag: string
  innerTag: string
  anchor: string
  suggestedText: string
}
