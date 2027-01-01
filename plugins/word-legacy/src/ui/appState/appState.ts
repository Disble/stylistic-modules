import { CORRECTION_INSTRUCTIONS_MAX_LENGTH, NO_RESULTS_FILTER } from '@stylistic/core'
import { beginWaiting } from '../../domain/waiting/waiting'
import type { AppEnv, AppState } from '../app/app.types'
import { copyValues, settingsFrom } from './appState.helpers'

/** The state of a pane that has just been opened: idle, restoring the review the document remembers. */
export function createAppState(env: AppEnv): AppState {
  const saved = settingsFrom(env, null)
  return {
    flow: undefined,
    current: { phase: 'idle', items: [] },
    view: 'main',
    restoring: true,
    filter: NO_RESULTS_FILTER,
    filterOpen: false,
    resolving: {},
    resolvingCount: 0,
    navigationNotes: {},
    resolutionNotes: {},
    feedbackOpen: {},
    feedbackComments: {},
    editing: {},
    updating: {},
    canUpdate: false,
    queue: Promise.resolve(),
    wordSlow: false,
    wordSlowTimer: undefined,
    strip: undefined,
    stripCounter: 0,
    stripPlayedId: 0,
    stripTimer: undefined,
    status: undefined,
    statusTimer: undefined,
    toast: undefined,
    toastCounter: 0,
    toastTimer: undefined,
    dialog: false,
    heroNote: undefined,
    selection: undefined,
    waiting: beginWaiting(),
    waitingSignature: '',
    askingCancel: false,
    cancelling: false,
    hadReview: false,
    freshHandled: false,
    savedInstructions: null,
    waitingScreen: undefined,
    lastSelectionText: undefined,
    drawn: undefined,
    saved: saved,
    draft: copyValues(saved),
    maxLength: CORRECTION_INSTRUCTIONS_MAX_LENGTH,
    saving: false,
    saveError: '',
    memoryStep: 'idle'
  }
}
