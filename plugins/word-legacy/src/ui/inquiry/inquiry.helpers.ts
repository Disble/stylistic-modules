import { inquiryActivityLabel, splitCitations } from '@stylistic/core'
import type { InquiryActivity, InquirySession, InquirySource, InquiryTurn } from '@stylistic/core'
import type { Item } from '../../domain/item/item.types'
import { renderBadges } from '../card/card.helpers'
import { createButton } from '../kit/button/button'
import { el } from '../kit/dom/dom'
import { createIcon } from '../kit/icon/icon'
import { createSpinner } from '../kit/spinner/spinner'
import { INQUIRY_COPY } from './inquiry.constants'
import type { Conversation, ConversationActions, Reference } from './inquiry.types'

/** A line whose first words only a screen reader hears. */
function labelled(tag: string, className: string, label: string, text: string): HTMLElement {
  const node = el(tag, className)
  node.appendChild(el('span', 'sr-only', label))
  node.appendChild(document.createTextNode(text))
  return node
}

/** Opens an http or https link in the system browser; any other link is ignored. */
export function openOriginalLink(url: string): void {
  if (!/^https?:\/\//i.test(url)) return
  if (typeof Office !== 'undefined' && Office.context && Office.context.ui && typeof Office.context.ui.openBrowserWindow === 'function') {
    Office.context.ui.openBrowserWindow(url)
    return
  }
  window.open(url, '_blank', 'noopener')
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
  const isComment = suggestion.type === 'comment-only'
  // An empty replacement deletes the text; a comment has no proposal at all.
  const proposed = suggestion.suggestedText || INQUIRY_COPY.removal
  const node = el('div', 'inquiry-reference')
  const toggle = el('button', 'inquiry-toggle')
  toggle.setAttribute('type', 'button')
  toggle.setAttribute('aria-controls', 'inquiry-detail')
  const title = el('span', 'inquiry-toggle-title', INQUIRY_COPY.reference)
  toggle.appendChild(title)
  const short = el('span', 'inquiry-short')
  short.appendChild(el('span', 'sr-only', INQUIRY_COPY.reference + '. '))
  short.appendChild(labelled('span', 'diff-original', INQUIRY_COPY.original, suggestion.anchor))
  if (!isComment) {
    short.appendChild(el('span', 'sr-only', '. '))
    short.appendChild(labelled('span', 'diff-suggested', INQUIRY_COPY.proposal, proposed))
  }
  toggle.appendChild(short)
  const detail = el('div', 'inquiry-detail')
  detail.id = 'inquiry-detail'
  detail.appendChild(renderBadges(item))
  detail.appendChild(labelled('div', 'diff-original', INQUIRY_COPY.original, suggestion.anchor))
  if (!isComment) {
    detail.appendChild(labelled('div', 'diff-suggested', INQUIRY_COPY.proposal, proposed))
  }
  detail.appendChild(el('div', 'card-justification', suggestion.justification))
  node.appendChild(toggle)
  node.appendChild(detail)

  function setOpen(open: boolean): void {
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false')
    detail.hidden = !open
    short.hidden = open
    title.hidden = !open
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

/** A collapsed button that shows or hides the list it controls. */
function createDisclosureButton(className: string, label: string, listId: string): HTMLButtonElement {
  const button = el('button', className) as HTMLButtonElement
  button.setAttribute('type', 'button')
  button.setAttribute('aria-expanded', 'false')
  button.setAttribute('aria-controls', listId)
  button.appendChild(document.createTextNode(label))
  return button
}

/** Opens or closes a disclosure and its list without rebuilding it. */
function setExpanded(button: HTMLButtonElement, list: HTMLElement, open: boolean): void {
  button.setAttribute('aria-expanded', open ? 'true' : 'false')
  list.hidden = !open
}

/** The "Ver original" button of one source. */
function createOriginalButton(source: InquirySource, actions: ConversationActions): HTMLButtonElement {
  return createButton({
    label: INQUIRY_COPY.sourceOriginal,
    variant: 'subtle',
    size: 'small',
    onClick: function () { actions.openOriginal(source.url) }
  })
}

/** The sources of one turn, folded under "Fuentes (N)"; each row can receive focus from its citation. */
function createSources(turn: InquiryTurn, turnIndex: number, actions: ConversationActions): { node: HTMLElement; open: (source: InquirySource) => void } {
  const listId = 'inquiry-sources-' + turnIndex
  const node = el('div', 'inquiry-sources')
  const toggle = createDisclosureButton('inquiry-sources-toggle', INQUIRY_COPY.sources + ' (' + turn.sources.length + ')', listId)
  const list = el('ol', 'inquiry-sources-list')
  list.id = listId
  list.hidden = true
  const items: HTMLElement[] = []
  const byNumber: { [number: string]: HTMLElement } = {}
  for (let i = 0; i < turn.sources.length; i++) {
    const source = turn.sources[i]
    if (!source) continue
    const item = el('li', 'inquiry-source')
    item.setAttribute('tabindex', '-1')
    item.appendChild(el('span', 'inquiry-source-number', '[' + source.number + ']'))
    const main = el('div', 'inquiry-source-main')
    main.appendChild(el('p', 'inquiry-source-title', source.title))
    main.appendChild(el('p', 'inquiry-source-kind', source.kind === 'web' ? INQUIRY_COPY.sourceKindWeb : INQUIRY_COPY.sourceKindSpecialist))
    if (source.consultedAt) main.appendChild(el('p', 'inquiry-source-date', INQUIRY_COPY.sourceConsulted + source.consultedAt))
    main.appendChild(createOriginalButton(source, actions))
    item.appendChild(main)
    list.appendChild(item)
    items.push(item)
    byNumber[String(source.number)] = item
  }
  toggle.addEventListener('click', function () {
    setExpanded(toggle, list, toggle.getAttribute('aria-expanded') !== 'true')
  })
  node.appendChild(toggle)
  node.appendChild(list)
  return {
    node: node,
    open: function (source: InquirySource) {
      setExpanded(toggle, list, true)
      for (let i = 0; i < items.length; i++) {
        const item = items[i]
        if (item && item.getAttribute('aria-current') === 'true') item.removeAttribute('aria-current')
      }
      const item = byNumber[String(source.number)]
      if (!item) return
      item.setAttribute('aria-current', 'true')
      item.focus()
    }
  }
}

/** The tools one turn used, folded under "Actividad (N)" with every line written as text. */
function createActivity(activity: InquiryActivity[], turnIndex: number): HTMLElement {
  const listId = 'inquiry-activity-' + turnIndex
  const node = el('div', 'inquiry-activity')
  const toggle = createDisclosureButton('inquiry-activity-toggle', INQUIRY_COPY.activity + ' (' + activity.length + ')', listId)
  const list = el('ul', 'inquiry-activity-list')
  list.id = listId
  list.hidden = true
  for (let i = 0; i < activity.length; i++) {
    const entry = activity[i]
    if (!entry) continue
    const failed = entry.outcome === 'error'
    list.appendChild(el('li', failed ? 'inquiry-activity-line inquiry-activity-line-failed' : 'inquiry-activity-line', inquiryActivityLabel(entry)))
  }
  toggle.addEventListener('click', function () {
    setExpanded(toggle, list, toggle.getAttribute('aria-expanded') !== 'true')
  })
  node.appendChild(toggle)
  node.appendChild(list)
  return node
}

/** One citation as a real button that opens its turn's sources at that source. */
function createCitationButton(number: number, source: InquirySource, sources: { open: (source: InquirySource) => void } | undefined): HTMLButtonElement {
  const button = el('button', 'inquiry-cite') as HTMLButtonElement
  button.setAttribute('type', 'button')
  button.setAttribute('aria-label', INQUIRY_COPY.citation + number + ': ' + source.title)
  button.appendChild(document.createTextNode('[' + number + ']'))
  button.addEventListener('click', function () {
    if (sources) sources.open(source)
  })
  return button
}

/** Wraps content in em and strong nodes according to the part's marks. */
function wrapEmphasis(content: Node, strong: boolean, emphasized: boolean): Node {
  let node = content
  if (emphasized) {
    const em = el('em')
    em.appendChild(node)
    node = em
  }
  if (strong) {
    const strongNode = el('strong')
    strongNode.appendChild(node)
    node = strongNode
  }
  return node
}

/** Writes the answer as text nodes and emphasis elements, turning only citations with a matching source into buttons. */
function appendAnswer(answer: HTMLElement, turn: InquiryTurn, sources: { open: (source: InquirySource) => void } | undefined): void {
  const parts = splitCitations(turn.answer, turn.sources)
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]
    if (!part) continue
    if (part.type === 'text') {
      answer.appendChild(wrapEmphasis(document.createTextNode(part.text), part.strong, part.emphasized))
    } else {
      answer.appendChild(wrapEmphasis(createCitationButton(part.number, part.source, sources), part.strong, part.emphasized))
    }
  }
}

/** One turn's answer: activity first, then the text and its citations, then the sources when the hub sent them. */
function createAnswer(turn: InquiryTurn, turnIndex: number, actions: ConversationActions): HTMLElement {
  const answer = el('div', 'inquiry-answer')
  if (turn.activity.length > 0) answer.appendChild(createActivity(turn.activity, turnIndex))
  let sources: { node: HTMLElement; open: (source: InquirySource) => void } | undefined
  if (turn.sources.length > 0) sources = createSources(turn, turnIndex, actions)
  appendAnswer(answer, turn, sources)
  if (sources) answer.appendChild(sources.node)
  return answer
}

/** The web permission prompt shown after the last answer. */
function createWebPrompt(actions: ConversationActions): HTMLElement {
  const node = el('div', 'inquiry-permission')
  node.appendChild(el('p', 'inquiry-permission-text', INQUIRY_COPY.permissionQuestion))
  const row = el('div', 'inquiry-permission-actions')
  row.appendChild(createButton({ label: INQUIRY_COPY.permissionAllow, onClick: actions.allowWeb }))
  row.appendChild(createButton({ label: INQUIRY_COPY.permissionDecline, onClick: actions.declineWeb }))
  node.appendChild(row)
  node.appendChild(el('p', 'inquiry-permission-note', INQUIRY_COPY.permissionNote))
  return node
}

/**
 * The scrolling conversation. Answered exchanges are added once and stay; only the lines at the end change, so a
 * screen reader hears what is new and not the whole conversation again.
 */
export function createConversation(session: InquirySession, actions: ConversationActions): Conversation {
  const node = el('div', 'inquiry-log')
  node.setAttribute('role', 'log')
  node.setAttribute('aria-label', INQUIRY_COPY.conversation)
  node.setAttribute('tabindex', '0')
  let drawn = 0
  let loose: HTMLElement[] = []
  let latest: HTMLElement | undefined

  /** The lines after the answered exchanges: the question on its way, the failure, the web prompt or the invitation. */
  function looseLines(): HTMLElement[] {
    if (session.pending) {
      if (session.pendingWeb) return [waitingLine()]
      return [labelled('div', 'inquiry-mine', INQUIRY_COPY.mine, session.draft.trim()), waitingLine()]
    }
    const lines: HTMLElement[] = []
    if (session.error) lines.push(errorLine(session.error))
    if (session.canAllowWeb) lines.push(createWebPrompt(actions))
    if (lines.length > 0) return lines
    return session.turns.length === 0 ? [el('div', 'inquiry-empty', INQUIRY_COPY.empty)] : []
  }

  function draw(): void {
    for (let i = 0; i < loose.length; i++) node.removeChild(loose[i] as HTMLElement)
    for (; drawn < session.turns.length; drawn++) {
      const turn = session.turns[drawn]
      if (!turn) continue
      if (turn.webAllowed) {
        latest = el('div', 'inquiry-allowed', INQUIRY_COPY.webAllowed)
        node.appendChild(latest)
      } else {
        latest = labelled('div', 'inquiry-mine', INQUIRY_COPY.mine, turn.question)
        node.appendChild(latest)
      }
      node.appendChild(createAnswer(turn, drawn, actions))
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
