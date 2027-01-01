import { INQUIRY_CONTINUITY_COPY, inquiryAttemptSummary, inquiryCutStepLabel, inquiryTitleLine } from '@stylistic/core'
import type { InquiryAttempt, InquiryNotice, InquirySentContext } from '@stylistic/core'
import { createButton } from '../kit/button/button'
import { el } from '../kit/dom/dom'
import { createIcon } from '../kit/icon/icon'
import { createRetryIcon, createStopIcon, createWarningIcon } from './inquiry.icons'
import { createAvatar, createFinishedStep } from './conversation.helpers'
import { createActivityDisclosure } from './inquiry.helpers'
import type { ConversationActions } from './inquiry.types'

/** Signature of a notice so only changed ones are rebuilt. */
export function noticeSignature(notice: InquiryNotice, compact: boolean): string {
  if (compact) return 'line|' + notice.title
  let signature = 'box|' + notice.kind + '|' + notice.title + '|' + (notice.help || '')
  for (let i = 0; i < notice.actions.length; i++) {
    const action = notice.actions[i]
    if (action) signature += '|' + action.id + ',' + action.label + ',' + (action.primary ? '1' : '0')
  }
  return signature
}

/** The box or small line that tells why an attempt was interrupted. */
export function createAttemptNotice(notice: InquiryNotice, compact: boolean, actions: ConversationActions): HTMLElement {
  if (compact) return el('p', 'small notice-line', inquiryTitleLine(notice.title))
  const box = el('div', 'notice' + (notice.kind === 'stopped' ? ' stopped' : ''))
  const title = el('div', 'notice-title')
  title.appendChild(notice.kind === 'stopped' ? createStopIcon() : createWarningIcon())
  title.appendChild(el('span', undefined, notice.title))
  box.appendChild(title)
  if (notice.help) box.appendChild(el('p', 'small notice-help', notice.help))
  const row = el('div', 'notice-actions')
  for (let i = 0; i < notice.actions.length; i++) {
    const action = notice.actions[i]
    if (!action) continue
    const button = createButton({
      label: action.label,
      ...(action.primary ? { variant: 'primary' as const } : {}),
      ...(action.id === 'retry' ? { icon: createRetryIcon() } : {}),
      onClick: function () {
        if (action.id === 'retry') actions.retry()
        else actions.focusModel()
      }
    })
    button.setAttribute('data-notice-action', action.id)
    row.appendChild(button)
  }
  box.appendChild(row)
  return box
}

/** One interrupted attempt: activity, optional partial text and its notice. */
export function createAttemptAnswer(
  attempt: InquiryAttempt,
  historyIndex: number,
  sent: InquirySentContext | undefined,
  notice: InquiryNotice,
  compact: boolean,
  actions: ConversationActions
): { node: HTMLElement; noticeNode: HTMLElement } {
  const answer = el('div', 'answer inquiry-answer inquiry-attempt')
  const head = el('div', 'answer-head')
  head.appendChild(createAvatar())
  const activity = el('div', 'activity inquiry-activity')
  const summaryText = inquiryAttemptSummary(attempt)
  if (attempt.steps.length > 0) {
    const listId = 'inquiry-attempt-steps-' + historyIndex
    const dismiss = createIcon({ name: 'dismiss', size: 12 })
    dismiss.setAttribute('class', 'icon dismiss')
    const disclosure = createActivityDisclosure(listId, dismiss, summaryText)
    const steps = disclosure.steps
    for (let i = 0; i < attempt.steps.length; i++) {
      const step = attempt.steps[i]
      if (!step) continue
      if (step.state === 'running') {
        const line = el('div', 'step-line inquiry-step inquiry-cut-step')
        const cutIcon = createIcon({ name: 'dismiss', size: 12 })
        cutIcon.setAttribute('class', 'icon dismiss')
        line.appendChild(cutIcon)
        line.appendChild(el('span', 'step-label', inquiryCutStepLabel(step)))
        steps.appendChild(line)
      } else {
        const built = createFinishedStep(step, sent, listId, i)
        steps.appendChild(built.line)
        if (built.detail) steps.appendChild(built.detail)
      }
    }
    activity.appendChild(disclosure.summary)
    activity.appendChild(steps)
  } else {
    const line = el('div', 'step-line inquiry-summary inquiry-summary-plain')
    const dismiss = createIcon({ name: 'dismiss', size: 12 })
    dismiss.setAttribute('class', 'icon dismiss')
    line.appendChild(dismiss)
    line.appendChild(el('span', 'summary-label', summaryText))
    activity.appendChild(line)
  }
  head.appendChild(activity)
  answer.appendChild(head)
  if (attempt.partial && attempt.partial.replace(/\s/g, '').length > 0) {
    const partial = el('div', 'partial')
    partial.appendChild(el('span', 'partial-mark', INQUIRY_CONTINUITY_COPY.incompleteMark))
    partial.appendChild(el('span', 'partial-text', attempt.partial))
    answer.appendChild(partial)
  }
  const noticeNode = createAttemptNotice(notice, compact, actions)
  answer.appendChild(noticeNode)
  return { node: answer, noticeNode: noticeNode }
}
