// The editorial questions about one card. The panel reads its session and changes neither the card nor the document.
import { createButton } from '../kit/button/button'
import { el } from '../kit/dom/dom'
import { createTextArea } from '../kit/textarea/textarea'
import { INQUIRY_COPY, QUESTION_MAX_LENGTH } from './inquiry.constants'
import { createConversation, createHead, createReference, openOriginalLink } from './inquiry.helpers'
import type { InquiryPanel, InquiryPanelOptions } from './inquiry.types'

/** The panel of one card: the way back, the card for reference, the conversation and the question box. */
export function createInquiryPanel(options: InquiryPanelOptions): InquiryPanel {
  const session = options.session
  const reference = createReference(options.item, options.onLayout)
  let webPending = false
  const conversation = createConversation(session, {
    isWebPending: function () { return webPending },
    allowWeb: function () { allowWeb() },
    declineWeb: function () { declineWeb() },
    openOriginal: openOriginalLink
  })
  const label = el('label', 'field-label', INQUIRY_COPY.question)
  label.setAttribute('for', 'inquiry-question')
  const box = createTextArea({
    id: 'inquiry-question',
    ariaLabel: INQUIRY_COPY.question,
    placeholder: '',
    rows: 2,
    maxLength: QUESTION_MAX_LENGTH,
    value: '',
    compact: true,
    onInput: function (value) {
      const failed = !!session.error
      session.edit(value)
      if (failed) conversation.draw()
      send.disabled = !session.canSend
    }
  })
  const send = createButton({ label: INQUIRY_COPY.send, variant: 'primary', onClick: ask })

  /** While a question is on its way the conversation shows it and the box is empty; a failure gives it back. */
  function draw(): void {
    conversation.draw()
    box.value = session.pending && !webPending ? '' : session.draft
    box.readOnly = session.pending
    send.disabled = !session.canSend
  }

  function ask(): void {
    const sent = session.send()
    if (!sent) return
    if (session.turns.length === 0) reference.collapse()
    draw()
    options.onLayout()
    conversation.showLatest()
    // The button has just been disabled: the focus would be lost with it.
    box.focus()
    void sent.then(function () {
      const follow = conversation.isAtEnd()
      draw()
      if (follow) conversation.showLatest()
    })
  }

  /** Repeats the last question with web permission; the draft stays untouched in the box. */
  function allowWeb(): void {
    const sent = session.allowWeb()
    if (!sent) return
    webPending = true
    draw()
    options.onLayout()
    conversation.showLatest()
    // The prompt button has just been removed: the focus goes to the box.
    box.focus()
    void sent.then(function () {
      webPending = false
      const follow = conversation.isAtEnd()
      draw()
      if (follow) conversation.showLatest()
    })
  }

  /** Hides the web prompt without sending anything and keeps the focus in the panel. */
  function declineWeb(): void {
    if (!session.canAllowWeb) return
    session.declineWeb()
    draw()
    box.focus()
  }

  box.addEventListener('keydown', function (event) {
    if (event.keyCode !== 13 || event.shiftKey) return
    event.preventDefault()
    ask()
  })

  const composer = el('div', 'inquiry-composer')
  composer.appendChild(label)
  composer.appendChild(box)
  composer.appendChild(send)
  const node = el('section', 'inquiry')
  node.setAttribute('aria-label', INQUIRY_COPY.title)
  node.appendChild(createHead(options.onBack))
  node.appendChild(reference.node)
  node.appendChild(conversation.node)
  node.appendChild(composer)
  draw()

  return {
    node: node,
    shown: function () {
      conversation.showLatest()
      box.focus()
    }
  }
}
