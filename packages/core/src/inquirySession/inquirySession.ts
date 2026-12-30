import { captureEditorialInquiry } from '../editorialInquiry/editorialInquiry'
import { fitInquirySurrounding, inquirySurrounding } from '../editorialInquiry/inquirySurrounding'
import type { EditorialInquiry, InquiryCard, InquiryDocument } from '../editorialInquiry/editorialInquiry.types'
import { inquiryStepsFromActivity } from './inquirySession.helpers'
import type {
  AskInquiry,
  InquiryActivity,
  InquiryAlternative,
  InquiryAlternatives,
  InquiryModel,
  InquiryModelOption,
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
  /** Whether the hub announced alternatives, or a check of the current announcement; without it no alternatives is requested. */
  alternatives?: boolean | (() => boolean)
  /** Whether the hub announced the current proposal in follow-ups, or a check of the current announcement. */
  proposalText?: boolean | (() => boolean)
  /** The models the hub offers; absent when it announced none. */
  models?: readonly InquiryModel[]
  /** The model the hub usually uses. */
  defaultModel?: string | null
  /** Reads the live steps of one question. */
  progressOf?: (progressId: string) => Promise<readonly InquiryStep[]>
  /** Runs `run` after `ms` milliseconds and returns a canceller; injected so tests never wait. */
  later?: (run: () => void, ms: number) => () => void
  /** Clock of when a poll arrived, in milliseconds; injected for tests. */
  now?: () => number
}

/** One pending card's in-memory view. Persistence and the authoritative thread live in the Hub. */
export class InquirySession {
  private readonly snapshot: EditorialInquiry
  private threadId?: string
  private webDeclined = false
  private webPending = false
  private resolvedSurrounding?: EditorialInquiry['surrounding']
  private readonly progressSetting: boolean | (() => boolean)
  private readonly alternativesSetting: boolean | (() => boolean)
  private readonly proposalTextSetting: boolean | (() => boolean)
  private currentText?: string
  private firstText?: string
  private readonly progressOf?: (progressId: string) => Promise<readonly InquiryStep[]>
  private readonly later?: (run: () => void, ms: number) => () => void
  private readonly now: () => number
  private readonly listeners: (() => void)[] = []
  private readonly offeredModels: InquiryModelOption[]
  private readonly defaultModel?: string
  private chosenModel?: string
  private waitingToken = 0
  private pollCancel?: () => void
  private polling = false
  private pollingPaused = false
  private activeProgressId?: string
  private reading = false
  private readSequence = 0
  private liveSteps: InquiryStep[] = []
  private liveStepsAt = 0
  readonly turns: InquiryTurn[] = []
  draft = ''
  pending = false
  error = ''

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
    this.later = settings.later
    this.now = settings.now ?? function () { return new Date().getTime() }
    const offered: InquiryModel[] = settings.models ? settings.models.slice() : []
    const wanted = settings.defaultModel ?? undefined
    let foundDefault: InquiryModel | undefined
    for (let index = 0; index < offered.length; index++) {
      const model = offered[index]
      if (model && wanted !== undefined && model.id === wanted) foundDefault = model
    }
    const ordered: InquiryModel[] = foundDefault ? [foundDefault] : []
    for (let index = 0; index < offered.length; index++) {
      const model = offered[index]
      if (model && model !== foundDefault) ordered.push(model)
    }
    this.defaultModel = foundDefault ? foundDefault.id : undefined
    this.offeredModels = ordered.map(function (model) {
      return { id: model.id, name: model.name, isDefault: model.id === (foundDefault ? foundDefault.id : undefined) }
    })
  }

  /** Whether the hub that answers now announced progress; polling needs the current announcement. */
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
    if (model === undefined) {
      if (this.chosenModel === undefined) return
      this.chosenModel = undefined
      this.notify()
      return
    }
    let offered = false
    for (let index = 0; index < this.offeredModels.length; index++) {
      if (this.offeredModels[index]?.id === model) offered = true
    }
    if (!offered || this.chosenModel === model) return
    this.chosenModel = model
    this.notify()
  }

  /** The steps of the question being answered, as the last poll reported them. */
  get pendingSteps(): readonly InquiryStep[] {
    return this.liveSteps
  }

  /** When the pending steps came from the hub, in milliseconds; zero before the first poll. */
  get pendingStepsAt(): number {
    return this.liveStepsAt
  }

  /** Whether the pending answer is a web search repeating the last question. */
  get pendingWeb(): boolean {
    return this.webPending
  }

  get canSend(): boolean {
    const length = this.draft.trim().length
    return !this.pending && length > 0 && length <= 4000
  }

  /** Whether the last answer suggested the web and the author can still allow it for that question. */
  get canAllowWeb(): boolean {
    const last = this.turns[this.turns.length - 1]
    return !this.pending && !this.webDeclined && !!this.threadId && !!last && last.webSuggested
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

  /** A pending draft doubles as the visible unanswered question. */
  edit(text: string): void {
    if (this.pending) return
    this.draft = text
    this.error = ''
  }

  /** Guard against repeated clicks before the host has redrawn its controls. */
  send(canAsk?: () => boolean): Promise<void> | undefined {
    if (!this.canSend) return
    const question = this.draft.trim()
    if (canAsk && !canAsk()) return
    if (this.threadId || !this.readDocument || this.resolvedSurrounding) {
      return this.askNow(question, this.resolvedSurrounding ?? this.snapshot.surrounding)
    }
    let readResult: InquiryDocument | Promise<InquiryDocument | undefined> | undefined
    try {
      readResult = this.readDocument(this.snapshot.card)
    } catch {
      readResult = undefined
    }
    if (readResult && typeof (readResult as { then?: unknown }).then === 'function') {
      const sequence = ++this.readSequence
      this.reading = true
      this.pending = true
      this.error = ''
      const settle = (document: InquiryDocument | undefined): Promise<void> | undefined => {
        if (!this.reading || sequence !== this.readSequence) return undefined
        this.reading = false
        if (canAsk && !canAsk()) {
          this.pending = false
          return undefined
        }
        this.resolvedSurrounding = this.surroundingFrom(document)
        return this.askNow(question, this.resolvedSurrounding)
      }
      return (readResult as Promise<InquiryDocument | undefined>).then(settle, () => settle(undefined))
    }
    const resolved = this.surroundingFrom(readResult as InquiryDocument | undefined)
    if (canAsk && !canAsk()) return
    this.resolvedSurrounding = resolved
    return this.askNow(question, this.resolvedSurrounding)
  }

  /** Repeats the last question with web permission in the same thread, leaving the draft alone. */
  allowWeb(): Promise<void> | undefined {
    if (!this.canAllowWeb) return
    const last = this.turns[this.turns.length - 1] as InquiryTurn
    const question = last.question
    const threadId = this.threadId as string
    this.pending = true
    this.webPending = true
    this.error = ''
    const progressId = this.progressAvailable() ? newInquiryProgressId() : undefined
    this.activeProgressId = progressId
    this.beginWaiting(progressId)
    const request = this.requestOf({ threadId: threadId, question: question, allowWeb: true }, progressId)
    return this.submit(request, question, true)
  }

  /** Hides the web prompt for the last answer; nothing is sent. */
  declineWeb(): void {
    if (!this.canAllowWeb) return
    this.webDeclined = true
  }

  /** Stops polling and cancels an unsent read, for revoked access or a pane torn down. */
  stopPolling(): void {
    this.cancelRead()
    this.pollingPaused = true
    const changed = this.liveSteps.length > 0 || this.liveStepsAt !== 0
    this.finishWaiting()
    if (changed) this.notify()
  }

  /** Stops polling while nobody sees the card; a question already asked still goes on. */
  pausePolling(): void {
    this.pollingPaused = true
    const changed = this.liveSteps.length > 0 || this.liveStepsAt !== 0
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

  /** Forgets an unsent read so a teardown or revoked access cannot send the question later. */
  private cancelRead(): void {
    if (!this.reading) return
    this.reading = false
    this.readSequence += 1
    this.pending = false
    this.error = ''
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

  /** Sends the first or a following question with the surrounding already fixed. */
  private askNow(question: string, surrounding: EditorialInquiry['surrounding']): Promise<void> | undefined {
    const cardNow = this.currentCard
    if (!this.threadId) this.firstText = cardNow.suggestedText
    const request = this.threadId
      ? { threadId: this.threadId, question: question }
      : { ...this.snapshot, card: cardNow, question: question, surrounding: surrounding }
    this.pending = true
    this.error = ''
    this.webDeclined = true
    const progressId = this.progressAvailable() ? newInquiryProgressId() : undefined
    this.activeProgressId = progressId
    this.beginWaiting(progressId)
    return this.submit(this.requestOf(request, progressId), question, false)
  }

  /** Sends one question and records its reply, whichever kind of question it is. */
  private submit(
    request:
      | (EditorialInquiry & { allowWeb?: true; progressId?: string; model?: string; alternatives?: true })
      | { threadId: string; question: string; allowWeb?: true; progressId?: string; model?: string; alternatives?: true; currentText?: string },
    question: string,
    webAllowed: boolean
  ): Promise<void> | undefined {
    let answer: Promise<InquiryReply>
    try {
      answer = this.ask(request)
    } catch (error) {
      this.fail(error)
      return undefined
    }
    if (!answer || typeof (answer as { then?: unknown }).then !== 'function') {
      this.fail(new Error('invalid inquiry reply'))
      return undefined
    }
    return answer.then(reply => {
      try {
        this.finishWaiting()
        this.activeProgressId = undefined
        if (!isValidReply(reply)) throw new Error('invalid inquiry reply')
        this.threadId = reply.threadId
        this.addTurn(question, reply, webAllowed)
        if (webAllowed) {
          this.webPending = false
          this.pending = false
        } else {
          this.webDeclined = false
          this.draft = ''
          this.pending = false
        }
      } catch (error) {
        this.fail(error)
      }
    }, (error: unknown) => {
      this.fail(error)
    })
  }

  /** Adds the chosen model and, when announced, the progressId, alternatives and current proposal. */
  private requestOf(
    request:
      | (EditorialInquiry & { allowWeb?: true; progressId?: string; model?: string; alternatives?: true })
      | { threadId: string; question: string; allowWeb?: true; progressId?: string; model?: string; alternatives?: true; currentText?: string },
    progressId: string | undefined
  ): (EditorialInquiry & { allowWeb?: true; progressId?: string; model?: string; alternatives?: true }) | { threadId: string; question: string; allowWeb?: true; progressId?: string; model?: string; alternatives?: true; currentText?: string } {
    if (progressId !== undefined) request.progressId = progressId
    if (this.chosenModel !== undefined) request.model = this.chosenModel
    if (this.alternativesAvailable()) request.alternatives = true
    if ('threadId' in request && this.proposalTextAvailable() && this.currentText !== this.firstText && this.currentText !== undefined) {
      request.currentText = this.currentText
    }
    return request
  }

  private beginWaiting(progressId: string | undefined): void {
    this.finishWaiting()
    const token = this.waitingToken
    if (progressId !== undefined && this.progressAvailable() && !this.pollingPaused) this.schedulePoll(token, progressId)
  }

  /** Stops the current chain without dropping the live steps of the question it was reading. */
  private restartWaiting(progressId: string): void {
    this.waitingToken += 1
    if (this.pollCancel) {
      const cancel = this.pollCancel
      this.pollCancel = undefined
      cancel()
    }
    this.polling = false
    const token = this.waitingToken
    if (this.progressAvailable() && !this.pollingPaused) this.schedulePoll(token, progressId)
  }

  private finishWaiting(): void {
    this.waitingToken += 1
    if (this.pollCancel) {
      const cancel = this.pollCancel
      this.pollCancel = undefined
      cancel()
    }
    this.polling = false
    this.liveSteps = []
    this.liveStepsAt = 0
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
    read(progressId).then(steps => {
      if (token !== this.waitingToken) return
      if (!this.pending || this.pollingPaused || !this.progressAvailable()) {
        this.polling = false
        return
      }
      this.liveSteps = Array.isArray(steps) ? steps.slice() : []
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

  private addTurn(question: string, reply: InquiryReply, webAllowed: boolean): void {
    const replySources = reply.sources
    const sources: InquirySource[] = Array.isArray(replySources) ? replySources.slice() : []
    const alternatives = cleanAlternatives(reply.alternatives)
    const replyActivity = reply.activity
    const activity: InquiryActivity[] = Array.isArray(replyActivity) ? replyActivity.slice() : []
    const replySteps = reply.steps
    const steps: InquiryStep[] = Array.isArray(replySteps) ? replySteps.slice() : inquiryStepsFromActivity(activity)
    const elapsedMs = reply.elapsedMs
    this.turns.push({
      question,
      answer: reply.answer,
      sources,
      ...(alternatives ? { alternatives } : {}),
      activity,
      steps,
      ...(typeof elapsedMs === 'number' && isFinite(elapsedMs) && elapsedMs >= 0 ? { elapsedMs } : {}),
      webSuggested: reply.webSuggested === true,
      webAllowed
    })
  }

  private fail(error: unknown): void {
    this.finishWaiting()
    this.activeProgressId = undefined
    this.webPending = false
    this.pending = false
    this.error = (error as { code?: string } | null)?.code === 'no_model'
      ? 'Selecciona un modelo para las consultas en Stylistic Hub.'
      : 'No se pudo obtener la respuesta. Puedes volver a intentarlo.'
  }
}
