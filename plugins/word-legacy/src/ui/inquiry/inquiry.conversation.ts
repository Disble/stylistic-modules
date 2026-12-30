import { INQUIRY_COPY } from "./inquiry.constants"
import { el } from "../kit/dom/dom"
import { inquiryDuration, inquiryStepDetail, inquiryStepLabel, inquiryStepsSummary } from "@stylistic/core"
import { createAvatar, createAnswer, createCitationChoice, createFinishedStep, createLiveLine, createWebPrompt, errorLine, fillStepDetail, removeNode, sentContext, stepSignature } from "./conversation.helpers"
import type { CitationChoice, LiveRecord } from "./conversation.helpers"
import type { InquirySession, InquiryStep } from "@stylistic/core"
import type { Conversation, ConversationActions, PendingStepView } from "./inquiry.types"
import { labelled } from "./inquiry.helpers"

/**
 * The scrolling conversation. Answered exchanges are added once and stay; while a question waits, the steps already
 * drawn are kept and only the new or changed ones are touched. The elapsed time is updated in place, and a separate
 * polite status announces each step, the end of the answer, an error and the web permission once.
 */
export function createConversation(session: InquirySession, actions: ConversationActions): Conversation {
  const node = el('div', 'consult-body inquiry-log')
  node.setAttribute('role', 'log')
  node.setAttribute('aria-live', 'off')
  node.setAttribute('aria-label', INQUIRY_COPY.conversation)
  node.setAttribute('tabindex', '0')
  const log = el('div', 'log')
  const statusNode = el('div', 'sr-only inquiry-status')
  statusNode.setAttribute('role', 'status')
  statusNode.setAttribute('aria-live', 'polite')
  statusNode.setAttribute('aria-atomic', 'true')
  node.appendChild(log)
  node.appendChild(statusNode)
  const selection: CitationChoice = createCitationChoice()
  let lastAnnounced = ''
  let drawn = 0
  let latestMine: HTMLElement | undefined
  let latestAnswer: HTMLElement | undefined
  let pendingMine: HTMLElement | undefined
  let pendingMineText = ''
  let pendingAnswer: HTMLElement | undefined
  let pendingStepsEl: HTMLElement | undefined
  let pendingViews: PendingStepView[] = []
  let pendingFallbackLine: HTMLElement | undefined
  let pendingFallbackElapsed: HTMLElement | undefined
  let pendingRecords: LiveRecord[] = []
  let pendingStartedAt = 0
  let wasPending = false
  let errorNode: HTMLElement | undefined
  let errorText = ''
  let permissionNode: HTMLElement | undefined
  let permissionAnswer: HTMLElement | undefined
  let permissionNeedsAnnounce = false
  let tick: number | undefined

  function announce(text: string): void {
    if (!text || text === lastAnnounced) return
    lastAnnounced = text
    statusNode.textContent = text
  }

  function stopTick(): void {
    if (tick !== undefined) {
      window.clearInterval(tick)
      tick = undefined
    }
  }

  function tickElapsed(): void {
    if (!document.documentElement.contains(node)) {
      stopTick()
      return
    }
    const now = new Date().getTime()
    for (let i = 0; i < pendingRecords.length; i++) {
      const record = pendingRecords[i]
      if (!record) continue
      let ms = record.base
      if (record.fallback) {
        ms = pendingStartedAt > 0 ? Math.max(0, now - pendingStartedAt) : 0
      } else if (record.at > 0) {
        ms += Math.max(0, now - record.at)
      }
      record.elapsed.textContent = inquiryDuration(ms)
    }
  }

  function startTick(): void {
    if (tick === undefined) tick = window.setInterval(tickElapsed, 100)
  }

  function clearPending(): void {
    removeNode(pendingMine)
    pendingMine = undefined
    pendingMineText = ''
    removeNode(pendingAnswer)
    pendingAnswer = undefined
    pendingStepsEl = undefined
    pendingViews = []
    pendingFallbackLine = undefined
    pendingFallbackElapsed = undefined
    pendingRecords = []
  }

  function removePermission(): void {
    removeNode(permissionNode)
    permissionNode = undefined
    permissionAnswer = undefined
    permissionNeedsAnnounce = false
  }

  function removeError(): void {
    removeNode(errorNode)
    errorNode = undefined
    errorText = ''
  }

  function createPendingAnswer(): HTMLElement {
    const answer = el('div', 'answer inquiry-answer')
    const head = el('div', 'answer-head')
    head.appendChild(createAvatar())
    const activity = el('div', 'activity inquiry-activity')
    const steps = el('div', 'steps inquiry-steps')
    activity.appendChild(steps)
    head.appendChild(activity)
    answer.appendChild(head)
    pendingStepsEl = steps
    pendingViews = []
    pendingFallbackLine = undefined
    pendingFallbackElapsed = undefined
    return answer
  }

  function ensurePendingMine(): void {
    if (session.pendingWeb) {
      if (pendingMine) {
        removeNode(pendingMine)
        pendingMine = undefined
        pendingMineText = ''
      }
      return
    }
    const text = session.draft.trim()
    if (!pendingMine) {
      pendingMine = labelled('div', 'mine inquiry-mine', INQUIRY_COPY.mine, text)
      pendingMineText = text
      if (pendingAnswer && pendingAnswer.parentNode === log) log.insertBefore(pendingMine, pendingAnswer)
      else log.appendChild(pendingMine)
    } else if (pendingMineText !== text) {
      while (pendingMine.firstChild) pendingMine.removeChild(pendingMine.firstChild)
      pendingMine.appendChild(el('span', 'sr-only', INQUIRY_COPY.mine))
      pendingMine.appendChild(document.createTextNode(text))
      pendingMineText = text
    }
  }

  function createPendingView(step: InquiryStep, sent: ReturnType<typeof sentContext>, index: number): PendingStepView {
    const signature = stepSignature(step)
    if (step.state === 'running') {
      const built = createLiveLine(inquiryStepLabel(step), inquiryDuration(step.durationMs))
      return { line: built.line, label: built.label, elapsed: built.elapsed, hasDetail: false, running: true, signature: signature }
    }
    const built = createFinishedStep(step, sent, 'inquiry-pending', index)
    return {
      line: built.line,
      detail: built.detail,
      label: built.label,
      hasDetail: built.hasDetail,
      running: false,
      signature: signature
    }
  }

  function insertView(view: PendingStepView): void {
    if (!pendingStepsEl) return
    const ref = pendingFallbackLine || null
    pendingStepsEl.insertBefore(view.line, ref)
    if (view.detail) pendingStepsEl.insertBefore(view.detail, ref)
  }

  function replaceView(oldView: PendingStepView, newView: PendingStepView): void {
    const wasFocused = document.activeElement === oldView.line
    const wasOpen = !!(oldView.detail && !oldView.detail.hidden)
    if (pendingStepsEl) {
      pendingStepsEl.insertBefore(newView.line, oldView.line)
      if (newView.detail) pendingStepsEl.insertBefore(newView.detail, oldView.line)
    }
    removeNode(oldView.line)
    removeNode(oldView.detail)
    if (wasOpen && newView.detail) {
      newView.line.setAttribute('aria-expanded', 'true')
      newView.detail.hidden = false
    }
    if (wasFocused && newView.line.tagName === 'BUTTON') (newView.line as HTMLButtonElement).focus()
  }

  function updatePendingSteps(sent: ReturnType<typeof sentContext>): void {
    const steps = session.pendingSteps
    let hasRunning = false
    for (let i = pendingViews.length - 1; i >= steps.length; i--) {
      const view = pendingViews[i]
      if (view) {
        removeNode(view.line)
        removeNode(view.detail)
      }
      pendingViews.length = i
    }
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i]
      if (!step) continue
      const running = step.state === 'running'
      if (running) hasRunning = true
      let view = pendingViews[i]
      if (!view) {
        view = createPendingView(step, sent, i)
        pendingViews[i] = view
        insertView(view)
        continue
      }
      const pairs = inquiryStepDetail(step, sent)
      const hasDetail = pairs.length > 0
      if (view.running !== running || (!running && view.hasDetail !== hasDetail)) {
        const replacement = createPendingView(step, sent, i)
        replaceView(view, replacement)
        pendingViews[i] = replacement
        view = replacement
      } else if (running) {
        const label = inquiryStepLabel(step)
        if (view.label.textContent !== label) view.label.textContent = label
        view.signature = stepSignature(step)
      } else {
        const signature = stepSignature(step)
        if (view.signature !== signature) {
          view.label.textContent = inquiryStepLabel(step) + ' · ' + inquiryDuration(step.durationMs)
          if (view.detail) fillStepDetail(view.detail, pairs)
          view.signature = signature
        }
      }
    }
    if (hasRunning) {
      if (pendingFallbackLine) {
        removeNode(pendingFallbackLine)
        pendingFallbackLine = undefined
        pendingFallbackElapsed = undefined
      }
    } else if (!pendingFallbackLine) {
      const built = createLiveLine(INQUIRY_COPY.running, '0,0 s')
      pendingFallbackLine = built.line
      pendingFallbackElapsed = built.elapsed
      if (pendingStepsEl) pendingStepsEl.appendChild(pendingFallbackLine)
    }
    pendingRecords = []
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i]
      const view = pendingViews[i]
      if (step && view && view.running && view.elapsed) {
        pendingRecords.push({ elapsed: view.elapsed, index: i, base: step.durationMs, at: session.pendingStepsAt, fallback: false })
      }
    }
    if (!hasRunning && pendingFallbackElapsed) {
      pendingRecords.push({ elapsed: pendingFallbackElapsed, index: -1, base: 0, at: pendingStartedAt, fallback: true })
    }
  }

  function ensurePendingNodes(): void {
    if (pendingAnswer && pendingAnswer.parentNode !== log) clearPending()
    if (!pendingAnswer) {
      pendingAnswer = createPendingAnswer()
      log.appendChild(pendingAnswer)
    }
    ensurePendingMine()
    updatePendingSteps(sentContext(session, 0))
  }

  function announceRunningStep(): void {
    const steps = session.pendingSteps
    for (let i = steps.length - 1; i >= 0; i--) {
      const step = steps[i]
      if (step && step.state === 'running') {
        announce(inquiryStepLabel(step))
        return
      }
    }
    announce(INQUIRY_COPY.running)
  }

  function restorePendingFocus(): void {
    if (!session.error && latestAnswer) {
      const last = session.turns[session.turns.length - 1]
      if (last && last.steps.length > 0) {
        const summary = latestAnswer.querySelector('.inquiry-summary') as HTMLElement | null
        if (summary) {
          summary.focus()
          return
        }
      }
    }
    actions.focusQuestion()
  }

  function draw(): void {
    const nowPending = session.pending
    const endedPending = wasPending && !nowPending
    if (nowPending && !wasPending) pendingStartedAt = new Date().getTime()
    if (!nowPending) {
      pendingStartedAt = 0
      wasPending = false
    } else {
      wasPending = true
    }
    const active = document.activeElement as HTMLElement | null
    const activeInPending = !!(
      active &&
      ((pendingAnswer && pendingAnswer.contains(active)) || (pendingMine && pendingMine.contains(active)))
    )
    if (!nowPending) {
      clearPending()
      stopTick()
    }
    for (; drawn < session.turns.length; drawn++) {
      const turn = session.turns[drawn]
      if (!turn) continue
      let mine: HTMLElement
      if (turn.webAllowed) {
        mine = el('div', 'inquiry-allowed', INQUIRY_COPY.webAllowed)
      } else {
        mine = labelled('div', 'mine inquiry-mine', INQUIRY_COPY.mine, turn.question)
      }
      log.appendChild(mine)
      latestMine = mine
      const answer = createAnswer(turn, drawn, actions, session, selection)
      log.appendChild(answer)
      latestAnswer = answer
    }
    if (session.pending) {
      ensurePendingNodes()
      removeError()
      removePermission()
      startTick()
      tickElapsed()
      announceRunningStep()
      return
    }
    if (session.error) {
      if (!errorNode || errorText !== session.error) {
        removeError()
        errorNode = errorLine(session.error)
        errorText = session.error
        log.appendChild(errorNode)
      }
      announce(errorText)
    } else {
      removeError()
    }
    if (endedPending && !session.error && session.turns.length > 0) {
      const turn = session.turns[session.turns.length - 1]
      if (turn) {
        const summary = inquiryStepsSummary(turn.steps, turn.sources, turn.elapsedMs)
        announce(INQUIRY_COPY.answerReady + (turn.steps.length > 0 ? '. ' + summary : ''))
      }
    }
    if (session.canAllowWeb && latestAnswer) {
      if (!permissionNode || permissionAnswer !== latestAnswer) {
        removePermission()
        permissionNode = createWebPrompt(actions)
        permissionAnswer = latestAnswer
        permissionNeedsAnnounce = true
        latestAnswer.appendChild(permissionNode)
      }
      if (permissionNode) {
        const buttons = permissionNode.querySelectorAll('button')
        const disabled = !actions.canAsk()
        for (let index = 0; index < buttons.length; index++) {
          const button = buttons[index] as HTMLButtonElement
          if (button.disabled !== disabled) button.disabled = disabled
        }
      }
      if (permissionNeedsAnnounce && !session.error) {
        announce(INQUIRY_COPY.permissionQuestion)
        permissionNeedsAnnounce = false
      }
    } else {
      removePermission()
    }
    if (activeInPending) restorePendingFocus()
  }

  return {
    node: node,
    draw: draw,
    isAtEnd: function () { return node.scrollHeight - node.scrollTop - node.clientHeight < 40 },
    showLatest: function () {
      let target: HTMLElement | undefined
      if (session.pending) {
        target = !session.pendingWeb && pendingMine ? pendingMine : (pendingAnswer || pendingMine)
      } else {
        target = latestMine
      }
      if (target) node.scrollTop = Math.max(0, target.offsetTop - 8)
    },
    destroy: stopTick
  }
}
