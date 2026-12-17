/** Largest chunk the splitter builds (characters); a single longer paragraph is sent as it is. */
export const MAX_CHUNK_SIZE = 100000

/** One or more blank lines. */
export const PARAGRAPH_BREAK = /\r?\n\s*\r?\n/

/** What joins the paragraphs of one chunk. */
export const CHUNK_PARAGRAPH_JOINER = '\n\n'
