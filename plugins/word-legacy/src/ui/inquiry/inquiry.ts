// The editorial questions about one card. The panel reads its session and changes neither the card nor the document.
import { INQUIRY_CONTINUITY_COPY } from '@stylistic/core'
import { createButton } from '../kit/button/button'
import { el } from '../kit/dom/dom'
import { createTextArea } from '../kit/textarea/textarea'
import { INQUIRY_COPY, QUESTION_MAX_LENGTH } from './inquiry.constants'
import { createConversation } from './inquiry.conversation'
import { createHead, createReference, openOriginalLink, createModelSelect, focusAfterWaitChange, syncModelControls } from './inquiry.helpers'
import { createSendIcon, createStopIcon } from './inquiry.icons'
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
    value: session.draft,
    compact: true,
    onInput: function (value) {
      session.edit(value)
      syncSendDisabled()
    }
  })
  const select = createModelSelect(session)
  const scope = el('div', 'scope')
  scope.hidden = true
  if (select) {
    scope.appendChild(el('span', 'small', INQUIRY_CONTINUITY_COPY.modelScope))
    const back = el('button', 'link', INQUIRY_CONTINUITY_COPY.modelBack) as HTMLButtonElement
    back.setAttribute('type', 'button')
    back.addEventListener('click', function () { session.chooseModel(undefined) })
    scope.appendChild(back)
  }
  const conversation = createConversation(session, {
    canAsk: function () { return allowed() },
    allowWeb: function () { allowWeb() },
    declineWeb: function () { declineWeb() },
    retry: function () { retry() },
    focusModel: function () { focusModel() },
    openOriginal: openOriginalLink,
    onLayout: options.onLayout,
    focusQuestion: function () { box.focus() },
    canUseAlternative: options.canUseAlternative === true && typeof options.onUseAlternative === 'function',
    useAlternative: options.onUseAlternative || function () {},
    initialText: options.initialText
  })
  const send = createButton({
    ariaLabel: INQUIRY_COPY.send,
    variant: 'primary',
    iconOnly: true,
    icon: createSendIcon(),
    onClick: ask
  })
  const stop = createButton({
    ariaLabel: INQUIRY_CONTINUITY_COPY.stop,
    iconOnly: true,
    icon: createStopIcon(),
    onClick: function () { session.stop(); box.focus() }
  })
  stop.setAttribute('title', INQUIRY_CONTINUITY_COPY.stop)
  let action: HTMLButtonElement = send
  let shownPending = false

  /** Keeps the send button's disabled state in step with the draft without redrawing the conversation. */
  function syncSendDisabled(): void {
    if (session.pending) return
    const canSend = session.canSend && allowed()
    if (send.disabled === canSend) send.disabled = !canSend
  }

  /** Swaps the send and stop buttons in the same place and size, keeping the composer usable. */
  function syncAction(): void {
    const pending = session.pending
    if (pending !== shownPending) {
      const next = pending ? stop : send
      if (action.parentNode) action.parentNode.replaceChild(next, action)
      action = next
      shownPending = pending
    }
    if (!pending) syncSendDisabled()
    else if (stop.disabled) stop.disabled = false
  }

  /** Keeps the composer controls in step with the session. */
  function syncComposer(): void {
    if (box.value !== session.draft) box.value = session.draft
    if (box.readOnly) box.readOnly = false
    syncAction()
    syncModelControls(select, scope, session)
  }

  /** While a question is on its way the conversation shows it and the box is empty; the next draft stays writable. */
  function draw(): void {
    const activeBefore = document.activeElement as HTMLElement | null
    const wasPending = shownPending
    conversation.draw()
    syncComposer()
    focusAfterWaitChange(session, conversation.node, box, activeBefore, wasPending)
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
    if (session.pending) return
    const sent = session.send(options.canAsk)
    if (!sent) return
    // The send button becomes the stop button: the focus would be lost with it.
    followSend(sent)
  }

  /** Repeats the interrupted attempt; its question and draft stay as they are. */
  function retry(): void {
    const sent = session.retry()
    if (!sent) return
    followSend(sent)
  }

  /** Repeats the last question with web permission; the draft stays untouched in the box. */
  function allowWeb(): void {
    if (!allowed()) return
    const sent = session.allowWeb()
    if (!sent) return
    followSend(sent)
  }

  /** Hides the web prompt without sending anything and keeps the focus in the panel. */
  function declineWeb(): void {
    if (!session.canAllowWeb) return
    session.declineWeb()
    draw()
    conversation.showLatest()
    box.focus()
  }

  /** Focuses the model selector and asks the host to open its picker when it can. */
  function focusModel(): void {
    if (!select) return
    select.focus()
    const picker = select as HTMLSelectElement & { showPicker?: () => void }
    if (typeof picker.showPicker === 'function') {
      try { picker.showPicker() } catch { /* The selector is still focused. */ }
    }
  }

  box.addEventListener('keydown', function (event) {
    if (event.keyCode !== 13 || event.shiftKey) return
    event.preventDefault()
    if (!session.pending) ask()
  })

  const row = el('div', 'compose-row')
  if (select) row.appendChild(select)
  row.appendChild(action)
  const composer = el('div', 'composer inquiry-composer')
  composer.appendChild(label)
  composer.appendChild(box)
  composer.appendChild(row)
  if (select) composer.appendChild(scope)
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
