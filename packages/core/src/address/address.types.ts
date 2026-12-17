import type { Span } from '../analysisText/analysisText.types'

/** The part of a suggestion that decides where it goes. */
export interface AddressableSuggestion {
  /** Paragraph-level context used to locate the suggestion in the text. */
  context: string
  /** Exact substring within `context` the suggestion targets. */
  anchor: string
  /** Replacement text of a track change; a line break in it cannot be applied. */
  suggestedText?: string
  /** `'track-change'` or `'comment-only'`; only a track change is refused for a line break. */
  type: string
}

/** Why a suggestion could not be placed. */
export type AddressFailureReason = 'command-error' | 'not-found' | 'ambiguous' | 'unsupported-paragraph-edit' | 'conflict'

/** Which search failed to find a not-found suggestion's text. */
export type AddressFailureStage = 'context' | 'anchor'

/** Why a span could not be found. */
export interface Refusal {
  reason: AddressFailureReason
  message: string
  stage?: AddressFailureStage
}

/** A suggestion placed: one exact span of one paragraph's text. */
export interface Placed {
  placed: true
  /** The span in the whole analysis text. */
  span: Span
  /** Index of the paragraph that holds the span. */
  paragraph: number
}

/** A suggestion refused, and why. */
export interface Refused extends Refusal {
  placed: false
}

/** What addressing decided for one suggestion. */
export type AddressOutcome = Placed | Refused
