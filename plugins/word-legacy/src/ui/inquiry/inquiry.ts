// The editorial questions about one card. The panel reads its session and changes neither the card nor the document.
import { createButton } from '../kit/button/button'
import { el } from '../kit/dom/dom'
import { createSelect } from '../kit/select/select'
import { createTextArea } from '../kit/textarea/textarea'
import { INQUIRY_COPY, QUESTION_MAX_LENGTH } from './inquiry.constants'
import { createConversation } from './inquiry.conversation'
import { createHead, createReference, openOriginalLink } from './inquiry.helpers'
import { createSendIcon } from './inquiry.icons'
import type { InquiryPanel, InquiryPanelOptions } from './inquiry.types'

/** The panel of one card: the way back, the card for reference, the conversation and the question box. */
export function createInquiryPanel(options: InquiryPanelOptions): InquiryPanel {
  const session = options.session
  const reference = createReference(options.item, options.onLayout)
  const label = el('label', 'sr-only', INQUIRY_COPY.question)
  label.setAttribute('for', 'inquiry-question')
  const box = createTextArea({
    id: 'inquiry-question',
    ariaLabel: INQUIRY_COPY.question,
    placeholder: INQUIRY_COPY.question,
    rows: 2,
    maxLength: QUESTION_MAX_LENGTH,
    value: '',
    compact: true,
    onInput: function (value) {
      const failed = !!session.error
      session.edit(value)
      if (failed) draw()
      else send.disabled = !(session.canSend && allowed())
    }
  })
  const conversation = createConversation(session, {
    canAsk: function () { return allowed() },
    allowWeb: function () { allowWeb() },
    declineWeb: function () { declineWeb() },
    openOriginal: openOriginalLink,
    onLayout: options.onLayout,
    focusQuestion: function () { box.focus() }
  })
  const send = createButton({
    ariaLabel: INQUIRY_COPY.send,
    variant: 'primary',
    iconOnly: true,
    icon: createSendIcon(),
    onClick: ask
  })

  /** The model selector, drawn only when the hub announced models. */
  let select: HTMLSelectElement | undefined
  if (session.modelOptions.length > 0) {
    const choices: { value: string; label: string }[] = []
    let initial = ''
    for (let i = 0; i < session.modelOptions.length; i++) {
      const model = session.modelOptions[i]
      if (!model) continue
      if (i === 0) initial = model.id
      choices.push({
        value: model.id,
        label: model.name + (model.isDefault ? INQUIRY_COPY.modelDefault : '')
      })
    }
    select = createSelect({
      ariaLabel: INQUIRY_COPY.model,
      choices: choices,
      value: session.selectedModel !== undefined ? session.selectedModel : initial,
      onChange: function (value) {
        let isDefault = false
        for (let i = 0; i < session.modelOptions.length; i++) {
          const model = session.modelOptions[i]
          if (model && model.id === value && model.isDefault) isDefault = true
        }
        if (isDefault) session.chooseModel(undefined)
        else session.chooseModel(value)
      }
    })
  }

  /** While a question is on its way the conversation shows it and the box is empty; a failure gives it back. */
  function draw(): void {
    conversation.draw()
    const next = session.pending && !session.pendingWeb ? '' : session.draft
    if (box.value !== next) box.value = next
    if (box.readOnly !== session.pending) box.readOnly = session.pending
    const canSend = session.canSend && allowed()
    if (send.disabled === canSend) send.disabled = !canSend
    if (select) {
      const desired = session.selectedModel !== undefined ? session.selectedModel : (session.modelOptions[0] ? session.modelOptions[0].id : '')
      if (select.value !== desired) select.value = desired
    }
  }

  function allowed(): boolean {
    return !options.canAsk || options.canAsk()
  }

  function followSend(sent: Promise<void>): void {
    reference.collapse()
    draw()
    options.onLayout()
    conversation.showLatest()
    box.focus()
    void sent.then(function () {
      const follow = conversation.isAtEnd()
      draw()
      if (follow) conversation.showLatest()
    })
  }

  function ask(): void {
    const sent = session.send(options.canAsk)
    if (!sent) return
    // The button has just been disabled: the focus would be lost with it.
    followSend(sent)
  }

  /** Repeats the last question with web permission; the draft stays untouched in the box. */
  function allowWeb(): void {
    if (!allowed()) return
    const sent = session.allowWeb()
    if (!sent) return
    // The prompt button has just been removed: the focus goes to the box.
    followSend(sent)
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

  const row = el('div', 'compose-row')
  if (select) row.appendChild(select)
  row.appendChild(send)
  const composer = el('div', 'composer inquiry-composer')
  composer.appendChild(label)
  composer.appendChild(box)
  composer.appendChild(row)
  const node = el('section', 'inquiry consult')
  node.setAttribute('aria-label', INQUIRY_COPY.title)
  node.appendChild(createHead(options.onBack))
  node.appendChild(reference.node)
  node.appendChild(conversation.node)
  node.appendChild(composer)
  draw()
  const stopListening = session.subscribe(function () { draw() })

  return {
    node: node,
    shown: function () {
      draw()
      conversation.showLatest()
      box.focus()
    },
    refresh: function () {
      draw()
    },
    destroy: function () {
      stopListening()
      conversation.destroy()
    }
  }
}
