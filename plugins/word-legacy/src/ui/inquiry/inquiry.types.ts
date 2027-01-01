import type { InquiryAttempt, InquirySession } from '@stylistic/core'
import type { Item } from '../../domain/item/item.types'

/** What a panel is built from. */
export interface InquiryPanelOptions {
  item: Item
  session: InquirySession
  onBack: () => void
  /** A part of the panel around the conversation changed its height. */
  onLayout: () => void
  /** Whether the hub still takes questions now; checked before reading and again before sending. */
  canAsk?: () => boolean
  /** The initial proposal when the card's proposal has changed. */
  initialText?: string
  /** Whether an alternative can be sent to the card's proposal field. */
  canUseAlternative?: boolean
  /** Opens the card's field with an alternative's text. */
  onUseAlternative?: (text: string) => void
}

/** The card the questions are about, which the reader can collapse. */
export interface Reference {
  node: HTMLElement
  collapse: () => void
}

/** What the conversation needs to do when the author acts in it. */
export interface ConversationActions {
  /** Whether the hub still takes questions now; its controls must agree with it. */
  canAsk: () => boolean
  /** Repeats the last question with web permission. */
  allowWeb: () => void
  /** Hides the web prompt without sending anything. */
  declineWeb: () => void
  /** Repeats the last interrupted attempt in the same conversation. */
  retry: () => void
  /** Focuses the model selector and opens it when the host allows it. */
  focusModel: () => void
  /** Opens a source link outside the pane when it is http or https. */
  openOriginal: (url: string) => void
  /** A part around the conversation changed its height. */
  onLayout: () => void
  /** Puts the focus on the question box, where a vanished waiting control hands it over. */
  focusQuestion: () => void
  /** Whether an alternative can be used on the card. */
  canUseAlternative: boolean
  /** Opens the card's field with an alternative's text. */
  useAlternative: (text: string) => void
  /** The initial proposal when the card's proposal has changed. */
  initialText?: string
}

/** The questions and answers so far. */
export interface Conversation {
  node: HTMLElement
  /** Brings the lines up to date with the session. */
  draw: () => void
  /** Whether the reader is at the end, and not reading back. */
  isAtEnd: () => boolean
  /** Scrolls to the last question, or to why it failed. */
  showLatest: () => void
  /** Stops the running-time timer when the panel is torn down. */
  destroy: () => void
}

/** One card's panel. It draws itself from its session, on screen or not, and never redraws the pane. */
export interface InquiryPanel {
  node: HTMLElement
  /** Called once the panel is on screen: shows the latest exchange and puts the focus in the question box. */
  shown: () => void
  /** Brings the controls up to date with the current access without moving the focus or the scroll. */
  refresh: () => void
  /** Stops listening and leaves no timer behind when the pane is torn down or the card leaves the review. */
  destroy: () => void
}

/** One pending step line and, when it has one, its detail box, as last drawn. */
export interface PendingStepView {
  line: HTMLElement
  detail?: HTMLElement
  label: HTMLElement
  elapsed?: HTMLElement
  hasDetail: boolean
  running: boolean
  signature: string
}

/** One rendered item of the conversation, kept so only new or changed nodes are touched. */
export type RenderedHistoryEntry = {
  id: number
  kind: 'turn' | 'attempt'
  nodes: HTMLElement[]
  mine?: HTMLElement
  answer?: HTMLElement
  attempt?: InquiryAttempt
  noticeNode?: HTMLElement
  noticeSignature?: string
}
