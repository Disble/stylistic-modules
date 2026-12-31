import { captureEditorialInquiry } from '../editorialInquiry/editorialInquiry'
import { fitInquirySurrounding, inquirySurrounding } from '../editorialInquiry/inquirySurrounding'
import type { EditorialInquiry, InquiryCard, InquiryDocument } from '../editorialInquiry/editorialInquiry.types'
import { inquiryModelOptions, inquiryStepsFromActivity } from './inquirySession.helpers'
import { INQUIRY_CONTINUITY_COPY, inquiryPlainText } from './inquirySession.notice'
import type {
  AskInquiry,
  InquiryActivity,
  InquiryAlternative,
  InquiryAlternatives,
  InquiryAttempt,
  InquiryFailure,
  InquiryHistoryItem,
  InquiryModel,
  InquiryModelOption,
  InquiryProgress,
  InquiryReply,
  InquirySource,
  InquiryStep,
  InquiryTurn
} from './inquirySession.types'

/** How often the panel asks the hub for the live steps of a waiting question. */
const PROGRESS_POLL_MS = 500

/** Counts the ids made in this runtime, so two questions never share one. */
let progressSequence = 0

/** A fresh id for one question: 16 to 64 characters of letters, digits and hyphens. */
function newInquiryProgressId(): string {
  progressSequence = (progressSequence + 1) % 46656
  const counter = progressSequence.toString(36)
  const time = new Date().getTime().toString(36)
  let random = ''
  while (random.length < 12) random += Math.floor(Math.random() * 36).toString(36)
  return time + '-' + counter + '-' + random
}

/** Whether a reply carries the thread and answer an ordinary failed question must reject. */
function isValidReply(reply: unknown): reply is InquiryReply {
  if (!reply || typeof reply !== 'object') return false
  const candidate = reply as { threadId?: unknown; answer?: unknown }
  return typeof candidate.threadId === 'string' && candidate.threadId.length > 0 && typeof candidate.answer === 'string' && candidate.answer.length > 0
}

function isRecord(value: unknown): value is { [key: string]: unknown } {
  return typeof value === 'object' && value !== null
}

function isNonBlank(value: unknown): value is string {
  return typeof value === 'string' && /\S/.test(value)
}

/** Keeps a reply's alternatives only when their shape is the contract's; malformed data is ignored. */
function cleanAlternatives(value: unknown): InquiryAlternatives | undefined {
  if (!isRecord(value)) return undefined
  const title = value.title
  if (!isNonBlank(title)) return undefined
  const list = value.options
  if (!Array.isArray(list)) return undefined
  const options: InquiryAlternative[] = []
  for (let index = 0; index < list.length; index += 1) {
    const entry = list[index]
    if (!isRecord(entry)) continue
    const intent = entry.intent
    const text = entry.text
    if (!isNonBlank(intent) || !isNonBlank(text)) continue
    options.push({ intent: intent, text: text })
  }
  if (options.length === 0) return undefined
  return { title: title, options: options }
}

/** Take only the text around an unambiguous anchor in the card's existing local context. */
export function inquiryExcerpt(card: InquiryCard): EditorialInquiry['surrounding'] {
  const { context, anchor } = card
  const index = context.indexOf(anchor)
  if (!anchor || index < 0 || index !== context.lastIndexOf(anchor)) return { before: '', after: '' }
  return fitInquirySurrounding({ before: context.slice(0, index), after: context.slice(index + anchor.length) })
}

/** Reads the document text or paragraphs around a card when the first question is sent. */
export type ReadInquiryDocument = (
  card: Readonly<InquiryCard>
) => InquiryDocument | Promise<InquiryDocument | undefined> | undefined

/** What the session needs of the hub besides asking: availability details, progress reads and timers. */
export interface InquirySessionOptions {
  /** Whether the hub announced progress, or a check of the current announcement; without it no progressId is sent and no poll runs. */
  progress?: boolean | (() => boolean)
  /** Whether the hub announced alternatives, or a check of the current announcement; without it no alternatives are requested. */
  alternatives?: boolean | (() => boolean)
  /** Whether the hub announced the current proposal in follow-ups, or a check of the current announcement. */
  proposalText?: boolean | (() => boolean)
  /** The models the hub offers; absent when it announced none. */
  models?: readonly InquiryModel[]
  /** The model the hub usually uses. */
  defaultModel?: string | null
  /** Reads the live steps and partial text of one question. */
  progressOf?: (progressId: string) => Promise<InquiryProgress | readonly InquiryStep[]>
  /** Tells the hub to stop one question; its result is ignored. */
  stopOf?: (progressId: string) => Promise<void>
  /** Called once when the hub answers a question about this card. */
  onAnswered?: () => void
  /** Runs `run` after `ms` milliseconds and returns a canceller; injected so tests never wait. */
  later?: (run: () => void, ms: number) => () => void
  /** Clock of when a poll arrived, in milliseconds; injected for tests. */
  now?: () => number
}

/** Metadata of the attempt currently waiting for its answer. */
interface ActiveAttempt {
  question: string
  allowWeb: boolean
  retried: boolean
  earlierPartial?: string
  model?: string
  modelName?: string
  provider?: string
  chosenModel?: string
  fromSend: boolean
}

/** One pending card's in-memory view. Persistence and the authoritative thread live in the Hub. */
export class InquirySession {
  private readonly snapshot: EditorialInquiry
  private threadId?: string
  private resolvedSurrounding?: EditorialInquiry['surrounding']
  private readonly progressSetting: boolean | (() => boolean)
  private readonly alternativesSetting: boolean | (() => boolean)
  private readonly proposalTextSetting: boolean | (() => boolean)
  private currentText?: string
  private firstText?: string
  private readonly progressOf?: (progressId: string) => Promise<InquiryProgress | readonly InquiryStep[]>
  private readonly stopOf?: (progressId: string) => Promise<void>
  private readonly onAnswered?: () => void
  private readonly later?: (run: () => void, ms: number) => () => void
  private readonly now: () => number
  private readonly listeners: (() => void)[] = []
  private readonly offeredModels: InquiryModelOption[]
  private readonly defaultModel?: string
  private chosenModel?: string
  private waitingToken = 0
  private attemptToken = 0
  private pollCancel?: () => void
  private polling = false
  private pollingPaused = false
  private activeProgressId?: string
  private active?: ActiveAttempt
  private reading = false
  private readSequence = 0
  private liveSteps: InquiryStep[] = []
  private liveStepsAt = 0
  private livePartial = ''
  private readonly entries: InquiryHistoryItem[] = []
  private entrySequence = 0
  private answered = false
  draft = ''
  pending = false
  pendingQuestion = ''

  constructor(
    source: InquiryCard & { proposed?: string },
    surrounding: EditorialInquiry['surrounding'],
    private readonly ask: AskInquiry,
    private readonly readDocument?: ReadInquiryDocument,
    options?: InquirySessionOptions
  ) {
    this.snapshot = captureEditorialInquiry('', source, fitInquirySurrounding(surrounding))
    this.currentText = this.snapshot.card.suggestedText
    this.firstText = this.snapshot.card.suggestedText
    const settings = options ?? {}
    this.progressSetting = settings.progress === undefined ? false : settings.progress
    this.alternativesSetting = settings.alternatives === undefined ? false : settings.alternatives
    this.proposalTextSetting = settings.proposalText === undefined ? false : settings.proposalText
    this.progressOf = settings.progressOf
    this.stopOf = settings.stopOf
    this.onAnswered = settings.onAnswered
    this.later = settings.later
    this.now = settings.now ?? function () { return new Date().getTime() }
    const modelSetup = inquiryModelOptions(settings.models, settings.defaultModel)
    this.defaultModel = modelSetup.defaultModel
    this.offeredModels = modelSetup.options
  }

  private progressAvailable(): boolean {
    const setting = this.progressSetting
    return typeof setting === 'function' ? setting() === true : setting === true
  }

  private alternativesAvailable(): boolean {
    const setting = this.alternativesSetting
    return typeof setting === 'function' ? setting() === true : setting === true
  }

  private proposalTextAvailable(): boolean {
    const setting = this.proposalTextSetting
    return typeof setting === 'function' ? setting() === true : setting === true
  }

  get card(): Readonly<InquiryCard> {
    return this.snapshot.card
  }

  /** The card with its current pending proposal, while the captured card stays the first one. */
  get currentCard(): Readonly<InquiryCard> {
    if (this.currentText === this.snapshot.card.suggestedText) return this.snapshot.card
    const changed: InquiryCard = { ...this.snapshot.card }
    if (this.currentText === undefined) delete changed.suggestedText
    else changed.suggestedText = this.currentText
    return changed
  }

  /** Shows the proposal the pending suggestion has now; it does not change the captured card or the thread. */
  setProposal(text: string): void {
    if (this.snapshot.card.type !== 'track-change' || this.currentText === text) return
    this.currentText = text
  }

  /** The surrounding text the session sent or would send with the first question. */
  get surrounding(): EditorialInquiry['surrounding'] {
    return this.resolvedSurrounding ?? this.snapshot.surrounding
  }

  /** The offered models, the usual one first and marked. */
  get modelOptions(): readonly InquiryModelOption[] {
    return this.offeredModels
  }

  /** The model chosen for this card, or the hub's usual one while the author has not changed it. */
  get selectedModel(): string | undefined {
    return this.chosenModel !== undefined ? this.chosenModel : this.defaultModel
  }

  /** Keeps the author's model for this card's next questions; `undefined` returns to the hub's usual one. */
  chooseModel(model: string | undefined): void {
    const wanted = model
    if (wanted === undefined) {
      if (this.chosenModel === undefined) return
      this.chosenModel = undefined
      this.notify()
      return
    }
    let offered = false
    for (let index = 0; index < this.offeredModels.length; index++) {
      if (this.offeredModels[index]?.id === wanted) offered = true
    }
    if (!offered || this.chosenModel === wanted) return
    this.chosenModel = wanted
    this.notify()
  }

  /** The successful turns of the conversation, in order; failed attempts live in `history`. */
  get turns(): InquiryTurn[] {
    const out: InquiryTurn[] = []
    for (let index = 0; index < this.entries.length; index++) {
      const entry = this.entries[index]
      if (entry && entry.kind === 'turn') out.push(entry.turn)
    }
    return out
  }

  /** The conversation in order: answered turns and interrupted attempts. */
  get history(): InquiryHistoryItem[] {
    return this.entries.slice()
  }

  /** The steps of the question being answered, as the last poll reported them. */
  get pendingSteps(): readonly InquiryStep[] {
    return this.liveSteps
  }

  /** When the pending steps came from the hub, in milliseconds; zero before the first poll. */
  get pendingStepsAt(): number {
    return this.liveStepsAt
  }

  /** The plain text written so far by the pending answer. */
  get pendingPartial(): string {
    return this.livePartial
  }

  /** Kept for older panels; failures live in interrupted attempts and their notices. */
  get error(): string {
    return ''
  }

  /** Whether the pending answer is a web search repeating the last question. */
  get pendingWeb(): boolean {
    return this.isPendingWeb
  }

  private isPendingWeb = false

  get canSend(): boolean {
    const length = this.draft.trim().length
    return !this.pending && length > 0 && length <= 4000
  }

  /** Whether the last answer suggested the web and the author can still allow it for that question. */
  get canAllowWeb(): boolean {
    if (this.pending || !this.threadId) return false
    const last = this.entries.length > 0 ? this.entries[this.entries.length - 1] : undefined
    return !!last && last.kind === 'turn' && last.turn.webSuggested && last.turn.webSkipped !== true && last.turn.webDeclined !== true
  }

  /** Listens to changes the session makes by itself, such as a poll of the live steps. */
  subscribe(listener: () => void): () => void {
    this.listeners.push(listener)
    const listeners = this.listeners
    return function () {
      const index = listeners.indexOf(listener)
      if (index >= 0) listeners.splice(index, 1)
    }
  }

  /** Keeps what the author writes; while waiting it is the next draft. */
  edit(text: string): void {
    this.draft = text
  }

  /** Sends the written question; the field becomes empty while the next draft is kept. */
  send(canAsk?: () => boolean): Promise<void> | undefined {
    if (!this.canSend) return
    const question = this.draft.trim()
    if (canAsk && !canAsk()) return
    this.draft = ''
    this.markWebSkipped()
    return this.startAttempt({ question: question, allowWeb: false, retried: false, fromSend: true }, canAsk)
  }

  /** Repeats the last question with web permission in the same thread, leaving the draft alone. */
  allowWeb(): Promise<void> | undefined {
    if (!this.canAllowWeb) return
    const last = this.entries[this.entries.length - 1]
    if (!last || last.kind !== 'turn') return
    return this.startAttempt({ question: last.turn.question, allowWeb: true, retried: false, fromSend: false })
  }

  /** Hides the web prompt for the last answer and leaves its local answer; nothing is sent. */
  declineWeb(): void {
    if (!this.canAllowWeb) return
    const last = this.entries[this.entries.length - 1]
    if (!last || last.kind !== 'turn') return
    const question = last.turn.question
    this.entries.push({
      kind: 'turn',
      id: this.nextEntryId(),
      turn: {
        question: question,
        answer: INQUIRY_CONTINUITY_COPY.webDeclinedAnswer,
        sources: [],
        activity: [],
        steps: [],
        webSuggested: false,
        webAllowed: false,
        webDeclined: true
      }
    })
  }

  /** Stops the waiting question at once, tells the hub without waiting and ignores its late reply. */
  stop(): void {
    if (!this.pending) return
    const active = this.active
    const progressId = this.activeProgressId
    if (progressId !== undefined && this.stopOf) {
      try {
        const answer = this.stopOf(progressId)
        if (answer && typeof (answer as { then?: unknown }).then === 'function') {
          ;(answer as Promise<void>).then(undefined, function () { return undefined })
        }
      } catch {
        // The stop call is best effort; the panel is already stopped.
      }
    }
    const steps = this.liveSteps.slice()
    const partial = this.livePartial
    this.attemptToken += 1
    this.endAttempt()
    if (active) {
      const failure: InquiryFailure = { kind: 'stopped' }
      if (active.model !== undefined) failure.model = active.model
      if (active.provider !== undefined) failure.provider = active.provider
      this.pushAttempt(active, failure, steps, partial)
    }
    this.notify()
  }

  /** Repeats the last failed attempt, replacing it, with the model selected now. */
  retry(): Promise<void> | undefined {
    if (this.pending) return
    const last = this.entries.length > 0 ? this.entries[this.entries.length - 1] : undefined
    if (!last || last.kind !== 'attempt') return
    this.entries.pop()
    const attempt = last.attempt
    const earlier = attempt.partial
    return this.startAttempt({
      question: attempt.question,
      allowWeb: attempt.webAllowed,
      retried: true,
      ...(earlier !== undefined ? { earlierPartial: earlier } : {}),
      fromSend: false
    })
  }

  /** Stops polling and cancels an unsent read, for revoked access or a pane torn down. */
  stopPolling(): void {
    this.pollingPaused = true
    if (this.reading) {
      this.cancelPendingAttempt(true)
      return
    }
    if (this.pending) {
      this.cancelWaiting()
      return
    }
    const changed = this.liveSteps.length > 0 || this.liveStepsAt !== 0 || this.livePartial !== ''
    this.finishWaiting()
    if (changed) this.notify()
  }

  /** Stops polling while nobody sees the card; a question already asked still goes on. */
  pausePolling(): void {
    this.pollingPaused = true
    if (this.pending) {
      this.cancelWaiting()
      return
    }
    const changed = this.liveSteps.length > 0 || this.liveStepsAt !== 0 || this.livePartial !== ''
    this.finishWaiting()
    if (changed) this.notify()
  }

  /** Resumes polling a question still waiting when its card is opened or access is accepted again. */
  resumePolling(): void {
    this.pollingPaused = false
    if (!this.pending || this.activeProgressId === undefined) return
    if (!this.progressAvailable() || this.polling) return
    this.restartWaiting(this.activeProgressId)
  }

  /** Cancels an unsent read without writing an attempt; restores the question when it was just sent. */
  private cancelPendingAttempt(restoreDraft: boolean): void {
    const active = this.active
    this.attemptToken += 1
    this.endAttempt()
    if (restoreDraft && active && active.fromSend && this.draft === '') this.draft = active.question
  }

  /** Marks the web permission of the last answer as skipped when another question follows it. */
  private markWebSkipped(): void {
    if (!this.threadId) return
    const index = this.entries.length - 1
    const last = index >= 0 ? this.entries[index] : undefined
    if (!last || last.kind !== 'turn') return
    if (!last.turn.webSuggested || last.turn.webSkipped === true || last.turn.webDeclined === true) return
    this.entries[index] = { ...last, turn: { ...last.turn, webSkipped: true } }
  }

  /** Computes the surrounding from a host read, or falls back to the captured excerpt. */
  private surroundingFrom(document: InquiryDocument | undefined): EditorialInquiry['surrounding'] {
    if (!document) return fitInquirySurrounding(this.snapshot.surrounding)
    try {
      return inquirySurrounding(document, this.snapshot.card) ?? fitInquirySurrounding(this.snapshot.surrounding)
    } catch {
      return fitInquirySurrounding(this.snapshot.surrounding)
    }
  }

  /** Starts one attempt: captures the model used, shows it waiting and sends it when the text is ready. */
  private startAttempt(
    fields: {
      question: string
      allowWeb: boolean
      retried: boolean
      earlierPartial?: string
      fromSend: boolean
    },
    canAsk?: () => boolean
  ): Promise<void> | undefined {
    const model = this.selectedModel
    let modelName: string | undefined
    let provider: string | undefined
    for (let index = 0; index < this.offeredModels.length; index++) {
      const option = this.offeredModels[index]
      if (option && option.id === model) {
        modelName = option.name
        if (option.provider !== undefined) provider = option.provider
      }
    }
    this.attemptToken += 1
    const token = this.attemptToken
    this.finishWaiting()
    this.active = {
      question: fields.question,
      allowWeb: fields.allowWeb,
      retried: fields.retried,
      ...(fields.earlierPartial !== undefined ? { earlierPartial: fields.earlierPartial } : {}),
      ...(model !== undefined ? { model: model } : {}),
      ...(modelName !== undefined ? { modelName: modelName } : {}),
      ...(provider !== undefined ? { provider: provider } : {}),
      ...(this.chosenModel !== undefined ? { chosenModel: this.chosenModel } : {}),
      fromSend: fields.fromSend
    }
    this.pending = true
    this.isPendingWeb = fields.allowWeb
    this.pendingQuestion = fields.allowWeb ? '' : fields.question
    const progressId = this.progressAvailable() ? newInquiryProgressId() : undefined
    this.activeProgressId = progressId
    this.beginWaiting(progressId)
    const needsRead =
      !fields.allowWeb && !this.threadId && !this.resolvedSurrounding && this.readDocument !== undefined
    if (!needsRead) return this.askNow(token, this.resolvedSurrounding ?? this.snapshot.surrounding)
    let readResult: InquiryDocument | Promise<InquiryDocument | undefined> | undefined
    try {
      readResult = this.readDocument ? this.readDocument(this.snapshot.card) : undefined
    } catch {
      readResult = undefined
    }
    if (readResult && typeof (readResult as { then?: unknown }).then === 'function') {
      const sequence = ++this.readSequence
      this.reading = true
      const settle = (document: InquiryDocument | undefined): Promise<void> | undefined => {
        if (token !== this.attemptToken || sequence !== this.readSequence || !this.pending) return undefined
        this.reading = false
        if (canAsk && !canAsk()) {
          this.cancelPendingAttempt(true)
          return undefined
        }
        this.resolvedSurrounding = this.surroundingFrom(document)
        return this.askNow(token, this.resolvedSurrounding)
      }
      return (readResult as Promise<InquiryDocument | undefined>).then(settle, () => settle(undefined))
    }
    if (canAsk && !canAsk()) {
      this.cancelPendingAttempt(true)
      return undefined
    }
    this.resolvedSurrounding = this.surroundingFrom(readResult as InquiryDocument | undefined)
    return this.askNow(token, this.resolvedSurrounding)
  }

  /** Sends the first question or a follow-up for the active attempt. */
  private askNow(token: number, surrounding: EditorialInquiry['surrounding']): Promise<void> | undefined {
    const active = this.active
    if (!active || token !== this.attemptToken) return undefined
    const cardNow = this.currentCard
    if (!this.threadId) this.firstText = cardNow.suggestedText
    let request:
      | (EditorialInquiry & { allowWeb?: true; progressId?: string; model?: string; alternatives?: true })
      | { threadId: string; question: string; allowWeb?: true; progressId?: string; model?: string; alternatives?: true; currentText?: string }
    if (active.allowWeb) {
      request = { threadId: this.threadId as string, question: active.question, allowWeb: true }
    } else if (this.threadId) {
      request = { threadId: this.threadId, question: active.question }
    } else {
      request = { ...this.snapshot, card: cardNow, question: active.question, surrounding: surrounding }
    }
    this.applyRequestFields(request, this.activeProgressId, active.chosenModel)
    return this.submit(request, active.question, active.allowWeb, token)
  }

  /** Adds the chosen model and, when announced, the progressId, alternatives and current proposal. */
  private applyRequestFields(
    request:
      | (EditorialInquiry & { allowWeb?: true; progressId?: string; model?: string; alternatives?: true })
      | { threadId: string; question: string; allowWeb?: true; progressId?: string; model?: string; alternatives?: true; currentText?: string },
    progressId: string | undefined,
    chosenModel: string | undefined
  ): void {
    if (progressId !== undefined) request.progressId = progressId
    if (chosenModel !== undefined) request.model = chosenModel
    if (this.alternativesAvailable()) request.alternatives = true
    if ('threadId' in request && this.proposalTextAvailable() && this.currentText !== this.firstText && this.currentText !== undefined) {
      request.currentText = this.currentText
    }
  }

  /** Sends one question and records its reply, whichever kind of question it is. */
  private submit(
    request:
      | (EditorialInquiry & { allowWeb?: true; progressId?: string; model?: string; alternatives?: true })
      | { threadId: string; question: string; allowWeb?: true; progressId?: string; model?: string; alternatives?: true; currentText?: string },
    question: string,
    webAllowed: boolean,
    token: number
  ): Promise<void> | undefined {
    let answer: Promise<InquiryReply>
    try {
      answer = this.ask(request)
    } catch (error) {
      this.fail(error, false)
      return undefined
    }
    if (!answer || typeof (answer as { then?: unknown }).then !== 'function') {
      this.fail(new Error('invalid inquiry reply'), true)
      return undefined
    }
    return answer.then(reply => {
      if (token !== this.attemptToken || !this.active) return
      try {
        if (!isValidReply(reply)) {
          this.fail(new Error('invalid inquiry reply'), true)
          return
        }
        this.finishWaiting()
        this.threadId = reply.threadId
        this.addTurn(question, reply, webAllowed)
        this.pending = false
        this.isPendingWeb = false
        this.pendingQuestion = ''
        this.activeProgressId = undefined
        this.active = undefined
      } catch (error) {
        this.fail(error, true)
      }
    }, (error: unknown) => {
      if (token !== this.attemptToken || !this.active) return
      this.fail(error, false)
    })
  }

  private beginWaiting(progressId: string | undefined): void {
    const token = this.waitingToken
    if (progressId !== undefined && this.progressAvailable() && !this.pollingPaused) this.schedulePoll(token, progressId)
  }

  /** Stops the current polling chain without dropping the live state of the running question. */
  private cancelWaiting(): void {
    this.waitingToken += 1
    if (this.pollCancel) {
      const cancel = this.pollCancel
      this.pollCancel = undefined
      cancel()
    }
    this.polling = false
  }

  /** Stops the current chain and starts a new one when polling is still available. */
  private restartWaiting(progressId: string): void {
    this.cancelWaiting()
    const token = this.waitingToken
    if (this.progressAvailable() && !this.pollingPaused) this.schedulePoll(token, progressId)
  }

  /** Clears the waiting state once the active attempt ends or is stopped. */
  private endAttempt(): void {
    this.reading = false
    this.readSequence += 1
    this.finishWaiting()
    this.pending = false
    this.isPendingWeb = false
    this.pendingQuestion = ''
    this.activeProgressId = undefined
    this.active = undefined
  }

  private finishWaiting(): void {
    this.cancelWaiting()
    this.liveSteps = []
    this.liveStepsAt = 0
    this.livePartial = ''
  }

  private schedulePoll(token: number, progressId: string): void {
    const later = this.later
    const read = this.progressOf
    if (!later || !read) return
    this.polling = true
    this.pollCancel = later(() => {
      this.pollCancel = undefined
      this.pollNow(token, progressId)
    }, PROGRESS_POLL_MS)
  }

  private pollNow(token: number, progressId: string): void {
    const read = this.progressOf
    if (token !== this.waitingToken) return
    if (!read || !this.pending || this.pollingPaused || !this.progressAvailable()) {
      this.polling = false
      return
    }
    read(progressId).then(result => {
      if (token !== this.waitingToken) return
      if (!this.pending || this.pollingPaused || !this.progressAvailable()) {
        this.polling = false
        return
      }
      if (Array.isArray(result)) {
        this.liveSteps = result.slice()
      } else {
        const progress = result as InquiryProgress
        this.liveSteps = Array.isArray(progress.steps) ? progress.steps.slice() : []
        if (typeof progress.partial === 'string') this.livePartial = inquiryPlainText(progress.partial)
      }
      this.liveStepsAt = this.now()
      this.notify()
      this.schedulePoll(token, progressId)
    }, () => {
      if (token !== this.waitingToken) return
      if (!this.pending || this.pollingPaused || !this.progressAvailable()) {
        this.polling = false
        return
      }
      this.schedulePoll(token, progressId)
    })
  }

  private notify(): void {
    const current = this.listeners.slice()
    for (let index = 0; index < current.length; index++) {
      const listener = current[index]
      if (listener) listener()
    }
  }

  private nextEntryId(): number {
    const id = this.entrySequence
    this.entrySequence += 1
    return id
  }

  private addTurn(question: string, reply: InquiryReply, webAllowed: boolean): void {
    const replySources = reply.sources
    const sources: InquirySource[] = Array.isArray(replySources) ? replySources.slice() : []
    const alternatives = cleanAlternatives(reply.alternatives)
    const replyActivity = reply.activity
    const activity: InquiryActivity[] = Array.isArray(replyActivity) ? replyActivity.slice() : []
    const replySteps = reply.steps
    const steps: InquiryStep[] = Array.isArray(replySteps) ? replySteps.slice() : inquiryStepsFromActivity(activity)
    const elapsedMs = reply.elapsedMs
    const turn: InquiryTurn = {
      question,
      answer: reply.answer,
      sources,
      ...(alternatives ? { alternatives } : {}),
      activity,
      steps,
      ...(typeof elapsedMs === 'number' && isFinite(elapsedMs) && elapsedMs >= 0 ? { elapsedMs } : {}),
      webSuggested: reply.webSuggested === true,
      webAllowed
    }
    this.entries.push({ kind: 'turn', id: this.nextEntryId(), turn })
    if (!this.answered && this.proposalTextAvailable()) {
      this.answered = true
      if (this.onAnswered) {
        try {
          this.onAnswered()
        } catch {
          // A host notification must not break the answer.
        }
      }
    }
  }

  /** Turn one failure into the kind its notice uses. */
  private failureOf(error: unknown, active: ActiveAttempt, invalidReply: boolean): InquiryFailure {
    const failure: InquiryFailure = { kind: 'other' }
    if (!invalidReply) {
      const candidate = error as { code?: unknown; status?: unknown } | null | undefined
      const code = candidate && typeof candidate.code === 'string' && candidate.code ? candidate.code : undefined
      const status = candidate && typeof candidate.status === 'number' ? candidate.status : undefined
      if (code === 'quota') failure.kind = 'quota'
      else if (code === 'connection') failure.kind = 'connection'
      else if (code === undefined && (status === undefined || status === 0)) failure.kind = 'connection'
      if (code !== undefined) failure.code = code
    }
    if (active.model !== undefined) failure.model = active.model
    if (active.provider !== undefined) failure.provider = active.provider
    return failure
  }

  /** Records the interrupted attempt under its question, keeping an earlier retry's partial text when nothing came. */
  private pushAttempt(active: ActiveAttempt, failure: InquiryFailure, steps: InquiryStep[], partial: string): void {
    const hasPartial = !!(partial && partial.replace(/\s/g, '').length > 0)
    let keptEarlierPartial = false
    let finalPartial = hasPartial ? partial : undefined
    if (!hasPartial && active.retried && active.earlierPartial && active.earlierPartial.replace(/\s/g, '').length > 0) {
      keptEarlierPartial = true
      finalPartial = active.earlierPartial
    }
    const attempt: InquiryAttempt = {
      question: active.question,
      webAllowed: active.allowWeb,
      ...(active.model !== undefined ? { model: active.model } : {}),
      ...(active.modelName !== undefined ? { modelName: active.modelName } : {}),
      ...(active.provider !== undefined ? { provider: active.provider } : {}),
      steps: steps.slice(),
      ...(finalPartial !== undefined ? { partial: finalPartial } : {}),
      failure,
      retried: active.retried,
      keptEarlierPartial
    }
    this.entries.push({ kind: 'attempt', id: this.nextEntryId(), attempt })
  }

  private fail(error: unknown, invalidReply: boolean): void {
    const active = this.active
    const steps = this.liveSteps.slice()
    const partial = this.livePartial
    this.endAttempt()
    if (active) {
      this.pushAttempt(active, this.failureOf(error, active, invalidReply), steps, partial)
    }
    this.notify()
  }
}
