import type { LocalPreferences, SettingsValues } from '../../domain/preferences/preferences.types'
import type { WaitingState } from '../../domain/waiting/waiting.types'
import type { Suggestion } from '../../domain/suggestion/suggestion.types'
import type { Flow, FlowState } from '../../flow/flow.types'
import type { Hub } from '@stylistic/hub-client'
import type { ProposalOrigin, ResultsFilterSelection } from '@stylistic/core'
import type { InquiryState } from '../inquiryActions/inquiryActions.types'
import type { ResultsModel } from '../results/results.types'
import type { MemoryStep } from '../settings/settings.types'
import type { WaitingScreen } from '../waiting/waiting.types'

/** What the pane needs of its surroundings. */
export interface AppEnv {
  /** Builds the flow; throws when the pane has no token. `onState` receives every state it publishes. */
  createFlow(onState: (state: FlowState) => void): Flow
  hub(): Hub
  /** The editorial questions; the check answers false, and never fails, when the pane has no token. */
  inquiries: Pick<Hub, 'canInquire' | 'inquire'>
  prefs: LocalPreferences
  documentTitle(): string | undefined
  /** Calls back with the selected text whenever it changes; never throws. */
  watchSelection(callback: (text: string) => void): void
}

/** The status bar message. */
interface StatusMessage {
  text: string
  type: 'success' | 'error'
}

/** The toast, with an optional action such as undo. */
export interface ToastMessage {
  id: number
  text: string
  action?: { label: string; run: () => void }
}

/** Scroll positions and filter focus captured before a redraw. */
export interface RenderMemory {
  body: number
  list: number
  rail: number
  focus: string | undefined
}

/** The nodes of the last full draw, so a waiting screen that stays can be patched without redrawing the frame. */
export interface DrawnNodes {
  app: HTMLElement
  view: HTMLElement
  status: StatusMessage | undefined
  statusNode?: HTMLElement
  toast: ToastMessage | undefined
  toastNode?: HTMLElement
}

/** Everything the pane remembers between draws. */
export interface AppState {
  flow: Flow | undefined
  current: FlowState
  view: 'main' | 'settings'
  restoring: boolean
  filter: ResultsFilterSelection
  filterOpen: boolean
  /** Focus key to restore after the next redraw, when the focused filter control disappears. */
  filterFocus?: string
  resolving: { [id: string]: boolean }
  resolvingCount: number
  navigationNotes: { [id: string]: string }
  resolutionNotes: { [id: string]: string }
  feedbackOpen: { [id: string]: boolean }
  feedbackComments: { [id: string]: string }
  /** The card whose proposal field is open, its text and the last failure note. */
  editing: { [id: string]: { text: string; origin?: ProposalOrigin; note?: string } }
  /** Cards whose proposal operation is waiting for Word. */
  updating: { [id: string]: boolean }
  /** The last announcement made by a proposal action, shown once in that card's live region. */
  announcement?: { id: string; text: string }
  /** Whether the flow offers proposal updates. */
  canUpdate: boolean
  queue: Promise<void>
  wordSlow: boolean
  wordSlowTimer: number | undefined
  strip: ResultsModel['strip']
  stripCounter: number
  stripPlayedId: number
  stripTimer: number | undefined
  status: StatusMessage | undefined
  statusTimer: number | undefined
  toast: ToastMessage | undefined
  toastCounter: number
  toastTimer: number | undefined
  dialog: boolean
  heroNote: string | undefined
  selection: { count: number; text: string } | undefined
  waiting: WaitingState
  waitingSignature: string
  askingCancel: boolean
  cancelling: boolean
  hadReview: boolean
  freshHandled: boolean
  savedInstructions: string | null
  waitingScreen: WaitingScreen | undefined
  lastSelectionText: string | undefined
  drawn: DrawnNodes | undefined
  /** The suggestions of the review whose availability was last checked, so decisions and redraws do not ask again. */
  inquiryReview?: readonly Suggestion[]
  /** Stable identity of that review, when the flow provides one. */
  inquiryReviewId?: string
  saved: SettingsValues
  draft: SettingsValues
  maxLength: number
  saving: boolean
  saveError: string
  memoryStep: MemoryStep
}

/** What every part of the pane receives: the root element, the environment, the state and a way to redraw. */
export interface AppContext {
  root: HTMLElement
  env: AppEnv
  s: AppState
  inquiry: InquiryState
  render(): void
}
