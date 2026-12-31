import type { Item } from '../../domain/item/item.types'
import { el } from '../kit/dom/dom'
import { createButton } from '../kit/button/button'
import { createIcon } from '../kit/icon/icon'
import { createSpinner } from '../kit/spinner/spinner'
import { createTextArea } from '../kit/textarea/textarea'
import { categoryKey } from '../../domain/waiting/waiting.helpers'
import { failureHeadline, failureDetail } from '../../domain/failure/failure'
import { canResolve } from '../../flow/flow'
import { INQUIRE_LABEL } from '../inquiry/inquiry.constants'
import { proposalText } from '../../flow/flow.helpers'
import {
  BLANK_PROPOSAL_MESSAGE,
  CANCEL_EDIT_LABEL,
  EDIT_PROPOSAL_LABEL,
  INITIAL_PROPOSAL_PREFIX,
  PROPOSAL_FIELD_LABEL,
  RESTORE_PROPOSAL_LABEL,
  RESTORE_PROPOSAL_ARIA_LABEL,
  SAVE_PROPOSAL_LABEL,
  TRACKED_EDIT_NOTE
} from '../../domain/updateMessages/updateMessages.constants'
import {
  buildSeverityAriaLabel,
  COMMENT_ACTION_COPY,
  COMMENT_BADGE_LABEL,
  CONFIRMING_LABEL,
  DISCARD_COPY,
  FEEDBACK_COPY,
  FEEDBACK_TOGGLE_ARIA_LABELS,
  NAVIGATE_ARIA_LABEL,
  SEVERITY_LABELS,
  STATUS_ICON_LABELS,
  SUGGESTION_ACTION_COPY
} from '@stylistic/design'
import type { CardHandlers, CardView } from './card.types'

/** Whether `text` begins with `prefix`. */
function startsWith(text: string, prefix: string): boolean {
  return text.slice(0, prefix.length) === prefix
}

/** How a card looks, from its status. */
export function visualState(item: Item): string {
  if (item.status === 'failed') return item.reason === 'not-found' ? 'not-found' : 'failed'
  if (item.status === 'accepted') return 'accepted'
  if (item.status === 'rejected') return 'rejected'
  return 'pending'
}

/** The icon of a card that has been resolved or failed. */
function statusIcon(item: Item): HTMLElement | undefined {
  const state = visualState(item)
  const table: { [state: string]: { name: 'checkCircle' | 'dismissCircle' | 'errorCircle' | 'searchInfo'; label: string } } = {
    accepted: { name: 'checkCircle', label: STATUS_ICON_LABELS.accepted },
    rejected: { name: 'dismissCircle', label: STATUS_ICON_LABELS.rejected },
    failed: { name: 'errorCircle', label: STATUS_ICON_LABELS.failed },
    'not-found': { name: 'searchInfo', label: STATUS_ICON_LABELS.notFound }
  }
  const entry = table[state]
  if (!entry) return undefined
  const holder = el('span', 'card-status card-status-' + state)
  holder.setAttribute('role', 'img')
  holder.setAttribute('aria-label', entry.label)
  holder.setAttribute('title', entry.label)
  holder.appendChild(createIcon({ name: entry.name, size: 20 }))
  return holder
}

/** The pills at the top of a card: category, severity (not for a failed one), comment mark and status icon. */
export function renderBadges(item: Item): HTMLElement {
  const suggestion = item.suggestion
  const badges = el('div', 'badges')
  badges.appendChild(el('span', 'pill pill-' + categoryAccent(suggestion.category), suggestion.category))
  if (item.status !== 'failed') {
    const label = (SEVERITY_LABELS as { [severity: string]: string })[suggestion.severity] || suggestion.severity
    const severity = el('span', 'severity severity-' + suggestion.severity)
    severity.setAttribute('aria-label', buildSeverityAriaLabel(label))
    severity.appendChild(el('span', 'severity-dot'))
    severity.appendChild(document.createTextNode(label))
    badges.appendChild(severity)
  }
  if (suggestion.type === 'comment-only') {
    const badge = el('span', 'badge-comment')
    badge.appendChild(createIcon({ name: 'comment', size: 14 }))
    badge.appendChild(document.createTextNode(COMMENT_BADGE_LABEL))
    badges.appendChild(badge)
  }
  const status = statusIcon(item)
  if (status) badges.appendChild(status)
  return badges
}

/** The click area of a card: a plain element that acts as a button, also from the keyboard (Enter and Space). */
function cardArea(onActivate: () => void): HTMLElement {
  const area = el('div', 'card-area')
  area.setAttribute('role', 'button')
  area.setAttribute('tabindex', '0')
  area.setAttribute('aria-label', NAVIGATE_ARIA_LABEL)
  area.addEventListener('click', function (event) {
    event.stopPropagation()
    onActivate()
  })
  area.addEventListener('keydown', function (event) {
    if (event.target !== area || (event.keyCode !== 13 && event.keyCode !== 32)) return
    event.preventDefault()
    onActivate()
  })
  return area
}

/** What a card says: why it failed, the original and proposal (no proposal while editing), or the comment reason. */
export function appendContent(node: HTMLElement, item: Item, handlers: CardHandlers, editing: boolean): boolean {
  const suggestion = item.suggestion
  if (item.status === 'failed') {
    node.appendChild(el('div', 'failure-label', failureHeadline(suggestion, item.reason)))
    node.appendChild(el('div', 'card-justification', suggestion.justification))
    const detail = failureDetail(item.reason, item.message)
    if (detail) node.appendChild(el('div', 'failure-detail', detail))
    return true
  }
  const area = cardArea(function () { handlers.onNavigate(suggestion.id) })
  if (suggestion.type === 'comment-only') {
    area.appendChild(el('div', 'card-justification', suggestion.justification))
    node.appendChild(area)
    return true
  }
  const diff = el('div', 'card-diff')
  diff.appendChild(el('div', 'diff-original', suggestion.anchor))
  if (!editing) diff.appendChild(el('div', 'diff-suggested', suggestion.suggestedText || ''))
  area.appendChild(diff)
  node.appendChild(area)
  return false
}

/** The notes under a card: why navigating failed, and how the last resolution ended. */
export function appendNotes(node: HTMLElement, view: CardView): void {
  if (view.navigationNote) node.appendChild(el('div', 'card-note', view.navigationNote))
  const note = view.resolutionNote || (view.item.status === 'closed' ? view.item.message : undefined)
  if (note) node.appendChild(el('div', 'card-note', note))
  if (view.item.updateNotice && view.item.updateNotice !== note) node.appendChild(el('div', 'card-note', view.item.updateNotice))
  if (view.item.status === 'marked' && view.state.tracked && view.item.suggestion.type === 'track-change') {
    node.appendChild(el('div', 'card-note', TRACKED_EDIT_NOTE))
  }
}

/** The initial proposal line and its restore action, when the proposal is no longer the initial one. */
export function changedBlock(view: CardView, handlers: CardHandlers): HTMLElement | undefined {
  const item = view.item
  if (item.status !== 'marked' || item.initialText === undefined || item.initialText === proposalText(item.suggestion)) return undefined
  const box = el('div', 'changed')
  box.appendChild(el('span', 'small', INITIAL_PROPOSAL_PREFIX + item.initialText))
  const restore = createButton({
    label: RESTORE_PROPOSAL_LABEL,
    ariaLabel: RESTORE_PROPOSAL_ARIA_LABEL,
    variant: 'subtle',
    icon: createIcon({ name: 'arrowUndo', size: 20 }),
    onClick: function () { handlers.onRestore(item.suggestion.id) }
  })
  restore.className += ' card-restore'
  if (!view.canUpdate || view.updating) restore.disabled = true
  box.appendChild(restore)
  return box
}

/** The open proposal field with its label, blank message, note and actions. */
function editBlock(view: CardView, handlers: CardHandlers): HTMLElement {
  const id = view.item.suggestion.id
  const field = el('div', 'field')
  const inputId = 'proposal-input-' + id
  const label = el('label', undefined, PROPOSAL_FIELD_LABEL)
  label.setAttribute('for', inputId)
  field.appendChild(label)
  const blankNote = el('div', 'small field-blank')
  const startBlank = view.editText.replace(/^\s+|\s+$/g, '').length === 0
  blankNote.hidden = !startBlank
  if (startBlank) blankNote.textContent = BLANK_PROPOSAL_MESSAGE
  const textarea = createTextArea({
    id: inputId,
    ariaLabel: PROPOSAL_FIELD_LABEL,
    placeholder: '',
    rows: 2,
    value: view.editText,
    compact: true,
    onInput: function (value) {
      handlers.onEditInput(id, value)
      const blank = value.replace(/^\s+|\s+$/g, '').length === 0
      save.disabled = blank || view.updating
      blankNote.hidden = !blank
      blankNote.textContent = blank ? BLANK_PROPOSAL_MESSAGE : ''
    }
  })
  field.appendChild(textarea)
  field.appendChild(blankNote)
  if (view.editNote) {
    const note = el('div', 'small field-note', view.editNote)
    note.setAttribute('role', 'alert')
    field.appendChild(note)
  }
  const actions = el('div', 'edit-actions')
  const save = createButton({
    label: SAVE_PROPOSAL_LABEL,
    variant: 'primary',
    disabled: view.editText.replace(/^\s+|\s+$/g, '').length === 0 || view.updating,
    onClick: function () { handlers.onSave(id) }
  })
  actions.appendChild(save)
  actions.appendChild(
    createButton({
      label: CANCEL_EDIT_LABEL,
      disabled: view.updating,
      onClick: function () { handlers.onCancelEdit(id) }
    })
  )
  field.appendChild(actions)
  return field
}

/** The proposal field when it is open, otherwise nothing. */
export function editBlockOf(view: CardView, handlers: CardHandlers): HTMLElement | undefined {
  return view.editing ? editBlock(view, handlers) : undefined
}

/** The footer of a card whose suggestion did not reach the document: it can only be discarded. */
function discardFooter(id: string, handlers: CardHandlers): HTMLElement {
  const footer = el('div', 'card-footer')
  const actions = el('div', 'card-actions')
  actions.appendChild(
    createButton({ label: DISCARD_COPY.label, ariaLabel: DISCARD_COPY.ariaLabel, variant: 'subtle', icon: createIcon({ name: 'delete', size: 20 }), onClick: function () { handlers.onDiscard(id) } })
  )
  footer.appendChild(actions)
  return footer
}

/** The optional feedback the author can leave with a resolution. */
function feedbackBox(id: string, comment: string, handlers: CardHandlers): HTMLTextAreaElement {
  return createTextArea({
    ariaLabel: FEEDBACK_COPY.ariaLabel,
    placeholder: FEEDBACK_COPY.placeholder,
    rows: 3,
    value: comment,
    compact: true,
    onInput: function (value) { handlers.onFeedbackInput(id, value) }
  })
}

/** The footer of a marked card: accept, reject and the feedback toggle with its box. */
function resolveFooter(view: CardView, handlers: CardHandlers): HTMLElement {
  const id = view.item.suggestion.id
  const commentOnly = view.item.suggestion.type === 'comment-only'
  const copy = commentOnly ? COMMENT_ACTION_COPY : SUGGESTION_ACTION_COPY
  const footer = el('div', 'card-footer')
  const actions = el('div', 'card-actions')
  actions.appendChild(
    createButton({
      label: copy.accept,
      ariaLabel: copy.acceptAriaLabel,
      variant: 'primary',
      icon: createIcon({ name: 'check', size: 20 }),
      onClick: function () { handlers.onResolve(id, 'accept') }
    })
  )
  actions.appendChild(
    createButton({
      label: copy.reject,
      ariaLabel: copy.rejectAriaLabel,
      icon: createIcon({ name: 'dismiss', size: 20 }),
      onClick: function () { handlers.onResolve(id, 'reject') }
    })
  )
  const toggle = createButton({
    ariaLabel: view.feedbackOpen ? FEEDBACK_TOGGLE_ARIA_LABELS.open : FEEDBACK_TOGGLE_ARIA_LABELS.closed,
    variant: 'subtle',
    iconOnly: true,
    icon: createIcon({ name: 'comment', size: 20 }),
    onClick: function () { handlers.onToggleFeedback(id) }
  })
  toggle.setAttribute('aria-expanded', view.feedbackOpen ? 'true' : 'false')
  actions.appendChild(toggle)
  footer.appendChild(actions)
  if (view.feedbackOpen) footer.appendChild(feedbackBox(id, view.feedbackComment, handlers))
  return footer
}

/** The line shown while Word has not confirmed the resolution. */
function confirmingNote(): HTMLElement {
  const confirming = el('div', 'card-confirming')
  confirming.appendChild(createSpinner({ size: 'small' }))
  confirming.appendChild(document.createTextNode(CONFIRMING_LABEL))
  return confirming
}

/** The footer a card has in its state, if any. */
export function footerOf(view: CardView, handlers: CardHandlers): HTMLElement | undefined {
  if (view.editing) return undefined
  if (view.resolving) return confirmingNote()
  if (view.updating) return confirmingNote()
  if (view.item.status === 'failed') return discardFooter(view.item.suggestion.id, handlers)
  if (canResolve(view.state, view.item)) return resolveFooter(view, handlers)
  return undefined
}

/** The entry to the editorial questions, on a card that is still pending; also when Word tracks its change itself. */
export function inquireRow(view: Pick<CardView, 'canInquire' | 'resolving' | 'item'>, handlers: Pick<CardHandlers, 'onInquire'>): HTMLElement | undefined {
  if (!view.canInquire || view.resolving || view.item.status !== 'marked') return undefined
  const row = el('div', 'card-inquire')
  row.appendChild(createButton({ label: INQUIRE_LABEL, variant: 'subtle', icon: createIcon({ name: 'chat', size: 20 }), onClick: function () { handlers.onInquire(view.item.suggestion.id) } }))
  return row
}

/** Editar and, when available, Consultar under a pending card. */
export function moreRow(view: CardView, handlers: CardHandlers): HTMLElement | undefined {
  if (view.item.status !== 'marked' || view.resolving || view.editing) return undefined
  const canEdit = view.canUpdate && view.item.suggestion.type !== 'comment-only' && !view.state.tracked
  const consult = inquireRow(view, handlers)
  if (!canEdit && !consult) return undefined
  const row = el('div', 'more')
  if (canEdit) {
    const edit = createButton({
      label: EDIT_PROPOSAL_LABEL,
      variant: 'subtle',
      icon: createIcon({ name: 'edit', size: 20 }),
      onClick: function () { handlers.onEdit(view.item.suggestion.id) }
    })
    edit.className += ' card-edit'
    row.appendChild(edit)
  }
  if (consult) row.appendChild(consult)
  return row
}

/** The accent of the category pill, from the prefix of its name; anything else is neutral. */
function categoryAccent(category: string): string {
  const key = categoryKey(category)
  if (startsWith(key, 'gramatic') || startsWith(key, 'grammar')) return 'grammar'
  if (startsWith(key, 'ortograf') || startsWith(key, 'spelling')) return 'spelling'
  if (startsWith(key, 'puntuac') || startsWith(key, 'punctuation')) return 'punctuation'
  if (startsWith(key, 'estilo') || startsWith(key, 'style')) return 'style'
  return 'neutral'
}

/** The hidden polite status region of one card. */
export function appendLive(node: HTMLElement, view: CardView): void {
  const live = el('div', 'sr-only card-live', view.announcement || '')
  live.setAttribute('role', 'status')
  live.setAttribute('aria-live', 'polite')
  live.setAttribute('aria-atomic', 'true')
  node.appendChild(live)
}
