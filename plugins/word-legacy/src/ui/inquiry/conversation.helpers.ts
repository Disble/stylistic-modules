import {
  INQUIRY_CONTINUITY_COPY,
  inquiryDuration,
  inquiryStepDetail,
  inquiryStepLabel,
  inquiryStepsSummary,
  splitCitations
} from '@stylistic/core'
import type {
  InquiryDetailPair,
  InquirySentContext,
  InquirySession,
  InquirySource,
  InquiryStep,
  InquiryTurn
} from '@stylistic/core'
import { createButton } from '../kit/button/button'
import { clear, el, setClass } from '../kit/dom/dom'
import { createIcon } from '../kit/icon/icon'
import { INQUIRY_COPY } from './inquiry.constants'
import { createActivityDisclosure } from './inquiry.helpers'
import { createAlternatives } from './inquiry.alternatives'
import {
  createAvatarIcon,
  createChevronRightIcon,
  createChevronUpIcon,
  createGlobeIcon
} from './inquiry.icons'
import type { ConversationActions } from './inquiry.types'

/** Removes a node from its place, when it has one. */
export function removeNode(node: HTMLElement | undefined): void {
  if (node && node.parentNode) node.parentNode.removeChild(node)
}

/** Opens or closes a disclosure and its list without rebuilding it. */
function setExpanded(button: HTMLButtonElement, list: HTMLElement, open: boolean): void {
  button.setAttribute('aria-expanded', open ? 'true' : 'false')
  list.hidden = !open
}

/** The sparkle avatar of one answer. */
export function createAvatar(): HTMLElement {
  const avatar = el('span', 'avatar')
  avatar.appendChild(createAvatarIcon())
  return avatar
}

/** What was really sent with the first question, for the step details. */
export function sentContext(session: InquirySession, turnIndex: number): InquirySentContext | undefined {
  if (turnIndex !== 0) return undefined
  const card = session.card
  const cardData: { original?: string; anchor?: string; suggestedText?: string; justification?: string } = {}
  cardData.original = card.original !== undefined ? card.original : card.anchor
  cardData.anchor = card.anchor
  if (card.suggestedText !== undefined) cardData.suggestedText = card.suggestedText
  cardData.justification = card.justification
  return { card: cardData, surrounding: session.surrounding }
}

/** The label and value pairs inside a step's detail box. */
export function fillStepDetail(detail: HTMLElement, pairs: InquiryDetailPair[]): void {
  clear(detail)
  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i]
    if (!pair) continue
    const group = el('div', 'step-detail-pair')
    group.appendChild(el('dt', undefined, pair.label))
    group.appendChild(el('dd', undefined, pair.value))
    detail.appendChild(group)
  }
}

/** One finished step line and, when it has one, its detail box. */
interface FinishedStepView {
  line: HTMLElement
  detail?: HTMLElement
  label: HTMLElement
  hasDetail: boolean
}

/** One step line with its check, text and duration, and its detail box when there is one. */
export function createFinishedStep(step: InquiryStep, sent: InquirySentContext | undefined, prefix: string, stepIndex: number): FinishedStepView {
  const pairs: InquiryDetailPair[] = inquiryStepDetail(step, sent)
  const hasDetail = pairs.length > 0
  const line = hasDetail ? (el('button', 'step-line inquiry-step') as HTMLButtonElement) : el('div', 'step-line inquiry-step')
  let detail: HTMLElement | undefined
  if (hasDetail) {
    line.setAttribute('type', 'button')
    line.setAttribute('aria-expanded', 'false')
    const detailId = prefix + '-detail-' + stepIndex
    line.setAttribute('aria-controls', detailId)
    detail = el('dl', 'step-detail')
    detail.id = detailId
    detail.hidden = true
    fillStepDetail(detail, pairs)
    line.addEventListener('click', function () {
      const open = line.getAttribute('aria-expanded') !== 'true'
      line.setAttribute('aria-expanded', open ? 'true' : 'false')
      if (detail) detail.hidden = !open
    })
  }
  const check = createIcon({ name: 'check', size: 12 })
  check.setAttribute('class', 'icon check')
  line.appendChild(check)
  const label = el('span', 'step-label', inquiryStepLabel(step) + ' · ' + inquiryDuration(step.durationMs))
  line.appendChild(label)
  if (hasDetail) line.appendChild(createChevronRightIcon(12, 'chevron'))
  return detail ? { line: line, detail: detail, label: label, hasDetail: true } : { line: line, label: label, hasDetail: false }
}

/** The line of a step that is still running, with the moving band and its elapsed time. */
export function createLiveLine(label: string, elapsed: string): { line: HTMLElement; elapsed: HTMLElement; label: HTMLElement } {
  const line = el('div', 'step-line live inquiry-live')
  line.appendChild(el('span', 'live-dot'))
  const text = el('span', 'live-label', label)
  line.appendChild(text)
  const time = el('span', 'elapsed', elapsed)
  time.setAttribute('aria-hidden', 'true')
  line.appendChild(time)
  return { line: line, elapsed: time, label: text }
}

/** The summary and the folded list of finished steps of one answer. */
function appendActivity(activity: HTMLElement, turn: InquiryTurn, turnIndex: number, sent: InquirySentContext | undefined): void {
  const listId = 'inquiry-steps-' + turnIndex
  const check = createIcon({ name: 'check', size: 12 })
  check.setAttribute('class', 'icon check')
  const disclosure = createActivityDisclosure(listId, check, inquiryStepsSummary(turn.steps, turn.sources, turn.elapsedMs))
  const steps = disclosure.steps
  for (let i = 0; i < turn.steps.length; i++) {
    const step = turn.steps[i]
    if (!step) continue
    const built = createFinishedStep(step, sent, listId, i)
    steps.appendChild(built.line)
    if (built.detail) steps.appendChild(built.detail)
  }
  activity.appendChild(disclosure.summary)
  activity.appendChild(steps)
}

/** One citation as a real button that selects its passage, its citation and its source. */
function createCitationButton(number: number, source: InquirySource, onClick: (button: HTMLButtonElement) => void): HTMLButtonElement {
  const button = el('button', 'cite inquiry-cite') as HTMLButtonElement
  button.setAttribute('type', 'button')
  button.setAttribute('aria-label', INQUIRY_COPY.citation + number + ': ' + source.title)
  button.appendChild(document.createTextNode('[' + number + ']'))
  button.addEventListener('click', function (event) {
    event.stopPropagation()
    onClick(button)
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

/** The last text node inside a node, when there is one. */
function lastTextNode(node: Node): Text | undefined {
  for (let child = node.lastChild; child; child = child.previousSibling) {
    if (child.nodeType === 3) return child as Text
    if (child.nodeType === 1) {
      const found = lastTextNode(child)
      if (found) return found
    }
  }
  return undefined
}

/** Removes an emptied text node and the empty emphasis wrappers it leaves behind. */
function removeEmptyText(text: Text, target: HTMLElement): void {
  const parent = text.parentNode
  if (parent) parent.removeChild(text)
  let at: Node | null = parent
  while (at && at !== target && at.childNodes.length === 0) {
    const up = at.parentNode
    if (up) up.removeChild(at)
    at = up
  }
}

/** Removes the blank space before a citation and keeps the last word with it in a no-wrap span. */
function prepareCitation(target: HTMLElement): HTMLElement {
  const keep = el('span', 'keep')
  const text = lastTextNode(target)
  if (!text) {
    target.appendChild(keep)
    return keep
  }
  const trimmed = (text.nodeValue || '').replace(/\s+$/, '')
  const match = /(\S+)$/.exec(trimmed)
  if (!match) {
    text.nodeValue = trimmed
    if (!trimmed) removeEmptyText(text, target)
    target.appendChild(keep)
    return keep
  }
  const word = match[1] || ''
  const before = trimmed.slice(0, match.index)
  const wrappers: Element[] = []
  let parent: Node | null = text.parentNode
  while (parent && parent !== target) {
    if (parent.nodeType === 1) wrappers.unshift(parent as Element)
    parent = parent.parentNode
  }
  text.nodeValue = before
  if (!before) removeEmptyText(text, target)
  let wordNode: Node = document.createTextNode(word)
  for (let i = wrappers.length - 1; i >= 0; i--) {
    const wrapper = wrappers[i] as Element
    const clone = el(wrapper.tagName.toLowerCase())
    clone.appendChild(wordNode)
    wordNode = clone
  }
  keep.appendChild(wordNode)
  target.appendChild(keep)
  return keep
}

/** Writes the answer as paragraphs of claim spans, turning citations into buttons. */
function appendAnswer(
  answer: HTMLElement,
  turn: InquiryTurn,
  citations: { [number: string]: HTMLButtonElement[] },
  onCitation: (claim: HTMLElement | undefined, button: HTMLButtonElement, number: number) => void
): void {
  const parts = splitCitations(turn.answer, turn.sources)
  let paragraph = el('p', 'cited')
  let claim: HTMLElement | undefined
  let groupClaim: HTMLElement | undefined
  let groupKeep: HTMLElement | undefined
  let hasCitation = false

  function ensureClaim(): HTMLElement {
    if (!claim) {
      claim = el('span', 'claim')
      paragraph.appendChild(claim)
    }
    return claim
  }

  function claimHasText(node: HTMLElement): boolean {
    return (node.textContent || '').replace(/\s+/g, '') !== ''
  }

  function endGroup(): void {
    groupClaim = undefined
    groupKeep = undefined
  }

  function endParagraph(): void {
    if (paragraph.firstChild) {
      if (hasCitation) paragraph.className = 'cited has-citations'
      answer.appendChild(paragraph)
    }
    paragraph = el('p', 'cited')
    claim = undefined
    endGroup()
    hasCitation = false
  }

  for (let index = 0; index < parts.length; index++) {
    const part = parts[index]
    if (!part) continue
    if (part.type === 'text') {
      const segments = part.text.split('\n')
      for (let s = 0; s < segments.length; s++) {
        const segment = segments[s]
        if (segment) {
          if (groupKeep && /^\s+$/.test(segment)) {
            groupKeep.appendChild(document.createTextNode(segment))
          } else {
            endGroup()
            const target = ensureClaim()
            target.appendChild(wrapEmphasis(document.createTextNode(segment), part.strong, part.emphasized))
          }
        }
        if (s < segments.length - 1) endParagraph()
      }
    } else {
      let target: HTMLElement | undefined
      let keep: HTMLElement
      if (groupKeep) {
        target = groupClaim
        keep = groupKeep
      } else {
        const passage = claim && claimHasText(claim) ? claim : undefined
        if (claim && !passage) {
          if (claim.parentNode) claim.parentNode.removeChild(claim)
          claim = undefined
        }
        if (passage) {
          target = passage
          keep = prepareCitation(passage)
          groupClaim = passage
          groupKeep = keep
        } else {
          keep = el('span', 'keep')
          paragraph.appendChild(keep)
          groupClaim = undefined
          groupKeep = keep
        }
      }
      const number = part.number
      const button = createCitationButton(number, part.source, function (clicked) {
        onCitation(target, clicked, number)
      })
      const key = String(number)
      if (!citations[key]) citations[key] = []
      ;(citations[key] as HTMLButtonElement[]).push(button)
      keep.appendChild(wrapEmphasis(button, part.strong, part.emphasized))
      claim = undefined
      hasCitation = true
    }
  }
  endParagraph()
}

/** The selection methods of one answer's sources list. */
interface SourcesSelection {
  select: (number: number, focus: boolean) => void
  clear: () => void
}

/** Keeps one citation, its passage and its source marked across the whole conversation. */
export interface CitationChoice {
  choose: (claim: HTMLElement | undefined, button: HTMLButtonElement, number: number, sources: SourcesSelection | undefined) => void
}

/** Creates the shared citation selection of one conversation. */
export function createCitationChoice(): CitationChoice {
  let selectedClaim: HTMLElement | undefined
  let selectedCitation: HTMLButtonElement | undefined
  let clearSource: (() => void) | undefined
  return {
    choose: function (claim, button, number, sources) {
      if (selectedClaim) setClass(selectedClaim, 'selected', false)
      if (selectedCitation) selectedCitation.removeAttribute('aria-current')
      if (clearSource) clearSource()
      selectedClaim = claim
      selectedCitation = button
      if (claim) setClass(claim, 'selected', true)
      button.setAttribute('aria-current', 'true')
      if (sources) {
        sources.select(number, true)
        clearSource = function () { sources.clear() }
      } else {
        clearSource = undefined
      }
    }
  }
}

/** The sources of one turn, folded under "Fuentes (N)"; each row can receive focus from its citation. */
function createSources(
  turn: InquiryTurn,
  turnIndex: number,
  actions: ConversationActions,
  citations: { [number: string]: HTMLButtonElement[] },
  origin: { [number: string]: HTMLButtonElement }
): { node: HTMLElement; select: (number: number, focus: boolean) => void; clear: () => void } {
  const listId = 'inquiry-sources-' + turnIndex
  const node = el('section', 'sources inquiry-sources')
  const toggle = el('button', 'sources-toggle inquiry-sources-toggle') as HTMLButtonElement
  toggle.setAttribute('type', 'button')
  toggle.setAttribute('aria-expanded', 'false')
  toggle.setAttribute('aria-controls', listId)
  toggle.appendChild(el('span', 'sources-toggle-label', INQUIRY_COPY.sources + ' (' + turn.sources.length + ')'))
  toggle.appendChild(createChevronUpIcon())
  const list = el('ol', 'inquiry-sources-list')
  list.id = listId
  list.hidden = true
  const items: HTMLElement[] = []
  const byNumber: { [number: string]: HTMLElement } = {}

  function focusCitation(number: number): void {
    const key = String(number)
    const direct = origin[key]
    if (direct) {
      direct.focus()
      return
    }
    const listOfCitations = citations[key]
    const first = listOfCitations && listOfCitations.length > 0 ? listOfCitations[0] : undefined
    if (first) first.focus()
  }

  function createSourceItem(source: InquirySource): HTMLElement {
    const item = el('li', 'source inquiry-source')
    item.setAttribute('tabindex', '-1')
    item.appendChild(el('span', 'source-n inquiry-source-number', '[' + source.number + ']'))
    const main = el('div', 'source-main inquiry-source-main')
    main.appendChild(el('p', 'source-title inquiry-source-title', source.title))
    let kindLine = source.kind === 'web' ? INQUIRY_COPY.sourceKindWeb : INQUIRY_COPY.sourceKindSpecialist
    if (source.consultedAt) kindLine += ' · ' + INQUIRY_COPY.sourceConsulted + source.consultedAt
    main.appendChild(el('p', 'small inquiry-source-kind', kindLine))
    if (source.excerpt) {
      const excerpt = el('p', 'source-excerpt inquiry-source-excerpt')
      const parts = splitCitations(source.excerpt, [])
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i]
        if (part && part.type === 'text') {
          excerpt.appendChild(wrapEmphasis(document.createTextNode(part.text), part.strong, part.emphasized))
        }
      }
      main.appendChild(excerpt)
    }
    const buttons = el('div', 'actions inquiry-source-actions')
    const back = createButton({
      label: INQUIRY_COPY.sourceBack,
      onClick: function () { focusCitation(source.number) }
    })
    back.className = back.className + ' inquiry-source-back'
    buttons.appendChild(back)
    const original = createButton({
      label: INQUIRY_COPY.sourceOriginal,
      variant: 'subtle',
      onClick: function () { actions.openOriginal(source.url) }
    })
    original.className = original.className + ' inquiry-source-original'
    buttons.appendChild(original)
    main.appendChild(buttons)
    item.appendChild(main)
    return item
  }

  for (let i = 0; i < turn.sources.length; i++) {
    const source = turn.sources[i]
    if (!source) continue
    const item = createSourceItem(source)
    list.appendChild(item)
    items.push(item)
    byNumber[String(source.number)] = item
  }
  toggle.addEventListener('click', function () {
    setExpanded(toggle, list, toggle.getAttribute('aria-expanded') !== 'true')
  })
  node.appendChild(toggle)
  node.appendChild(list)
  function clearSelection(): void {
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (!item) continue
      setClass(item, 'selected', false)
      item.removeAttribute('aria-current')
    }
  }
  return {
    node: node,
    select: function (number: number, focus: boolean) {
      setExpanded(toggle, list, true)
      clearSelection()
      const item = byNumber[String(number)]
      if (!item) return
      setClass(item, 'selected', true)
      item.setAttribute('aria-current', 'true')
      if (focus) item.focus()
    },
    clear: clearSelection
  }
}

/** The single activity line of an answer that did not search the web. */
function webDeclinedActivity(): HTMLElement {
  const line = el('div', 'step-line inquiry-step inquiry-web-declined')
  const icon = createIcon({ name: 'dismiss', size: 12 })
  icon.setAttribute('class', 'icon dismiss')
  line.appendChild(icon)
  line.appendChild(el('span', 'step-label', INQUIRY_CONTINUITY_COPY.webDeclinedActivity))
  return line
}

/** One turn's answer: activity first, then the paragraphs and their citations, then the sources. */
export function createAnswer(turn: InquiryTurn, turnIndex: number, actions: ConversationActions, session: InquirySession, choice?: CitationChoice): HTMLElement {
  const answer = el('div', 'answer inquiry-answer')
  const head = el('div', 'answer-head')
  head.appendChild(createAvatar())
  const activity = el('div', 'activity inquiry-activity')
  const sent = sentContext(session, turnIndex)
  if (turn.webDeclined) activity.appendChild(webDeclinedActivity())
  else if (turn.steps.length > 0) appendActivity(activity, turn, turnIndex, sent)
  head.appendChild(activity)
  answer.appendChild(head)
  if (turn.webDeclined) {
    appendAnswer(answer, turn, {}, function () {})
    return answer
  }
  const citations: { [number: string]: HTMLButtonElement[] } = {}
  const origin: { [number: string]: HTMLButtonElement } = {}
  const sourcesView = turn.sources.length > 0 ? createSources(turn, turnIndex, actions, citations, origin) : undefined
  const selection = choice || createCitationChoice()
  appendAnswer(answer, turn, citations, function (claim, button, number) {
    origin[String(number)] = button
    selection.choose(claim, button, number, sourcesView)
  })
  if (turn.alternatives) {
    answer.appendChild(createAlternatives(turn.alternatives, session.card, turnIndex, {
      initialText: actions.initialText,
      canUse: actions.canUseAlternative,
      onUse: actions.useAlternative
    }))
  }
  if (sourcesView) answer.appendChild(sourcesView.node)
  return answer
}

/** The web permission prompt shown after the last answer. */
export function createWebPrompt(actions: ConversationActions): HTMLElement {
  const node = el('div', 'permission inquiry-permission')
  node.appendChild(el('p', 'inquiry-permission-text', INQUIRY_COPY.permissionQuestion))
  const allow = createButton({
    label: INQUIRY_COPY.permissionAllow,
    icon: createGlobeIcon(),
    onClick: actions.allowWeb
  })
  allow.className = allow.className + ' inquiry-permission-allow'
  const decline = createButton({ label: INQUIRY_COPY.permissionDecline, onClick: actions.declineWeb })
  decline.className = decline.className + ' inquiry-permission-decline'
  const buttons = el('div', 'actions inquiry-permission-actions')
  buttons.appendChild(allow)
  buttons.appendChild(decline)
  node.appendChild(buttons)
  node.appendChild(el('p', 'small inquiry-permission-note', INQUIRY_COPY.permissionNote))
  return node
}

/** The content signature of one step, to update only the one that changed. */
export function stepSignature(step: InquiryStep): string {
  return step.kind + '|' + step.state + '|' + (step.query || '') + '|' + (step.result || '') + '|' + String(step.durationMs)
}

/** One elapsed node of a running step and how long it had already run when last polled. */
export interface LiveRecord {
  elapsed: HTMLElement
  index: number
  base: number
  at: number
  fallback: boolean
}
