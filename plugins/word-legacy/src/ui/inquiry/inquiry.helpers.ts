import type { InquirySession } from '@stylistic/core'
import type { Item } from '../../domain/item/item.types'
import { renderBadges } from '../card/card.helpers'
import { createButton } from '../kit/button/button'
import { el } from '../kit/dom/dom'
import { createIcon } from '../kit/icon/icon'
import { createSpinner } from '../kit/spinner/spinner'
import { INQUIRY_COPY } from './inquiry.constants'
import type { Conversation, Reference } from './inquiry.types'

/** A line whose first words only a screen reader hears. */
function labelled(tag: string, className: string, label: string, text: string): HTMLElement {
  const node = el(tag, className)
  node.appendChild(el('span', 'sr-only', label))
  node.appendChild(document.createTextNode(text))
  return node
}

/** The way back and the title. */
export function createHead(onBack: () => void): HTMLElement {
  const head = el('div', 'inquiry-head')
  const back = createButton({ ariaLabel: INQUIRY_COPY.back, variant: 'subtle', iconOnly: true, icon: createIcon({ name: 'back', size: 20 }), onClick: onBack })
  back.setAttribute('title', INQUIRY_COPY.back)
  head.appendChild(back)
  head.appendChild(el('h2', 'inquiry-title', INQUIRY_COPY.title))
  return head
}

/** The card the questions are about: whole at first, one line per text once it is collapsed. */
export function createReference(item: Item, onLayout: () => void): Reference {
  const suggestion = item.suggestion
  const node = el('div', 'inquiry-reference')
  const toggle = el('button', 'inquiry-toggle')
  toggle.setAttribute('type', 'button')
  toggle.setAttribute('aria-controls', 'inquiry-detail')
  toggle.appendChild(el('span', 'inquiry-toggle-title', INQUIRY_COPY.reference))
  const short = el('span', 'inquiry-short')
  short.appendChild(el('span', 'diff-original', suggestion.anchor))
  toggle.appendChild(short)
  const detail = el('div', 'inquiry-detail')
  detail.id = 'inquiry-detail'
  detail.appendChild(renderBadges(item))
  detail.appendChild(labelled('div', 'diff-original', INQUIRY_COPY.original, suggestion.anchor))
  if (suggestion.type !== 'comment-only') {
    short.appendChild(el('span', 'diff-suggested', suggestion.suggestedText || ''))
    detail.appendChild(labelled('div', 'diff-suggested', INQUIRY_COPY.proposal, suggestion.suggestedText || ''))
  }
  detail.appendChild(el('div', 'card-justification', suggestion.justification))
  node.appendChild(toggle)
  node.appendChild(detail)

  function setOpen(open: boolean): void {
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false')
    detail.hidden = !open
    short.hidden = open
  }
  setOpen(true)
  toggle.addEventListener('click', function () {
    setOpen(detail.hidden)
    onLayout()
  })
  return { node: node, collapse: function () { setOpen(false) } }
}

/** The line shown while the hub has not answered. */
function waitingLine(): HTMLElement {
  const line = el('div', 'inquiry-wait')
  line.appendChild(createSpinner({ size: 'small' }))
  line.appendChild(document.createTextNode(INQUIRY_COPY.waiting))
  return line
}

/** Why the last question got no answer. */
function errorLine(text: string): HTMLElement {
  const line = el('div', 'inquiry-error', text)
  line.setAttribute('role', 'alert')
  return line
}

/**
 * The scrolling conversation. Answered exchanges are added once and stay; only the lines at the end change, so a
 * screen reader hears what is new and not the whole conversation again.
 */
export function createConversation(session: InquirySession): Conversation {
  const node = el('div', 'inquiry-log')
  node.setAttribute('role', 'log')
  node.setAttribute('aria-label', INQUIRY_COPY.conversation)
  node.setAttribute('tabindex', '0')
  let drawn = 0
  let loose: HTMLElement[] = []
  let latest: HTMLElement | undefined

  /** The lines after the answered exchanges: the question on its way, the failure, or the invitation to ask. */
  function looseLines(): HTMLElement[] {
    if (session.pending) return [labelled('div', 'inquiry-mine', INQUIRY_COPY.mine, session.draft.trim()), waitingLine()]
    if (session.error) return [errorLine(session.error)]
    return session.turns.length === 0 ? [el('div', 'inquiry-empty', INQUIRY_COPY.empty)] : []
  }

  function draw(): void {
    for (let i = 0; i < loose.length; i++) node.removeChild(loose[i] as HTMLElement)
    for (; drawn < session.turns.length; drawn++) {
      const turn = session.turns[drawn] as InquirySession['turns'][number]
      latest = labelled('div', 'inquiry-mine', INQUIRY_COPY.mine, turn.question)
      node.appendChild(latest)
      node.appendChild(el('div', 'inquiry-answer', turn.answer))
    }
    loose = looseLines()
    for (let i = 0; i < loose.length; i++) node.appendChild(loose[i] as HTMLElement)
  }

  return {
    node: node,
    draw: draw,
    isAtEnd: function () { return node.scrollHeight - node.scrollTop - node.clientHeight < 40 },
    showLatest: function () {
      const target = loose[0] || latest
      if (target) node.scrollTop = Math.max(0, target.offsetTop - 8)
    }
  }
}
