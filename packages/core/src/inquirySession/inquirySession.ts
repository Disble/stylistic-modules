import { captureEditorialInquiry } from '../editorialInquiry/editorialInquiry'
import type { EditorialInquiry, InquiryCard } from '../editorialInquiry/editorialInquiry.types'
import type { AskInquiry, InquiryTurn } from './inquirySession.types'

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

  get canSend(): boolean {
    const length = this.draft.trim().length
    return !this.pending && length > 0 && length <= 4000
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
    return this.ask(request).then(reply => {
      this.threadId = reply.threadId
      this.turns.push({ question, answer: reply.answer })
      this.draft = ''
      this.pending = false
    }, (error: unknown) => {
      this.pending = false
      this.error = (error as { code?: string } | null)?.code === 'no_model'
        ? 'Selecciona un modelo para las consultas en Stylistic Hub.'
        : 'No se pudo obtener la respuesta. Puedes volver a intentarlo.'
    })
  }
}
