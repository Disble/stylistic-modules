import { captureEditorialInquiry } from '../editorialInquiry/editorialInquiry'
import type { EditorialInquiry, InquiryCard } from '../editorialInquiry/editorialInquiry.types'
import type { AskInquiry, InquiryActivity, InquiryReply, InquirySource, InquiryTurn } from './inquirySession.types'

/** Take only the text around an unambiguous anchor in the card's existing local context. */
export function inquiryExcerpt(card: InquiryCard): EditorialInquiry['surrounding'] {
  const { context, anchor } = card
  const index = context.indexOf(anchor)
  if (!anchor || index < 0 || index !== context.lastIndexOf(anchor)) return { before: '', after: '' }
  return { before: context.slice(0, index), after: context.slice(index + anchor.length) }
}

/** One pending card's in-memory view. Persistence and the authoritative thread live in the Hub. */
export class InquirySession {
  private readonly snapshot: EditorialInquiry
  private threadId?: string
  private webDeclined = false
  private webPending = false
  readonly turns: InquiryTurn[] = []
  draft = ''
  pending = false
  error = ''

  constructor(
    source: InquiryCard & { proposed?: string },
    surrounding: EditorialInquiry['surrounding'],
    private readonly ask: AskInquiry
  ) {
    this.snapshot = captureEditorialInquiry('', source, surrounding)
  }

  get card(): Readonly<InquiryCard> {
    return this.snapshot.card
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

  /** A pending draft doubles as the visible unanswered question. */
  edit(text: string): void {
    if (this.pending) return
    this.draft = text
    this.error = ''
  }

  /** Guard against repeated clicks before the host has redrawn its controls. */
  send(): Promise<void> | undefined {
    if (!this.canSend) return
    const question = this.draft.trim()
    const request = this.threadId ? { threadId: this.threadId, question } : { ...this.snapshot, question }
    this.pending = true
    this.error = ''
    this.webDeclined = true
    return this.ask(request).then(reply => {
      this.threadId = reply.threadId
      this.addTurn(question, reply, false)
      this.webDeclined = false
      this.draft = ''
      this.pending = false
    }, (error: unknown) => {
      this.fail(error)
    })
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
    return this.ask({ threadId, question, allowWeb: true }).then(reply => {
      this.threadId = reply.threadId
      this.addTurn(question, reply, true)
      this.webPending = false
      this.pending = false
    }, (error: unknown) => {
      this.fail(error)
    })
  }

  /** Hides the web prompt for the last answer; nothing is sent. */
  declineWeb(): void {
    if (!this.canAllowWeb) return
    this.webDeclined = true
  }

  private addTurn(question: string, reply: InquiryReply, webAllowed: boolean): void {
    const replySources = reply.sources
    const sources: InquirySource[] = Array.isArray(replySources) ? replySources.slice() : []
    const replyActivity = reply.activity
    const activity: InquiryActivity[] = Array.isArray(replyActivity) ? replyActivity.slice() : []
    this.turns.push({
      question,
      answer: reply.answer,
      sources,
      activity,
      webSuggested: reply.webSuggested === true,
      webAllowed
    })
  }

  private fail(error: unknown): void {
    this.webPending = false
    this.pending = false
    this.error = (error as { code?: string } | null)?.code === 'no_model'
      ? 'Selecciona un modelo para las consultas en Stylistic Hub.'
      : 'No se pudo obtener la respuesta. Puedes volver a intentarlo.'
  }
}
