import {
  INQUIRY_CONTINUITY_COPY,
  inquiryDuration,
  inquiryInterruptedAnnouncement,
  inquiryNotice,
  inquiryRetryWillUseAnnouncement,
  inquiryStepDetail,
  inquiryStepLabel,
  inquiryStepsSummary
} from '@stylistic/core'
import type { InquiryAttempt, InquiryHistoryItem, InquirySession, InquiryStep } from '@stylistic/core'
import { INQUIRY_COPY } from './inquiry.constants'
import { el } from '../kit/dom/dom'
import {
  createAnswer,
  createAvatar,
  createCitationChoice,
  createFinishedStep,
  createLiveLine,
  createWebPrompt,
  fillStepDetail,
  removeNode,
  sentContext,
  stepSignature
} from './conversation.helpers'
import { createAttemptAnswer, createAttemptNotice, noticeSignature } from './conversationAttempt.helpers'
import type { CitationChoice, LiveRecord } from './conversation.helpers'
import type { Conversation, ConversationActions, PendingStepView, RenderedHistoryEntry } from './inquiry.types'
import { labelled } from './inquiry.helpers'

/** The scrolling conversation: turns, interrupted attempts, live steps, partial text and announcements. */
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
  const rendered: RenderedHistoryEntry[] = []
  const skippedNodes: { [id: string]: HTMLElement } = {}
  const interruptedAnnounced: { [id: string]: boolean } = {}
  const declinedAnnounced: { [id: string]: boolean } = {}
  let lastAnnounced = ''
  let historyReady = false
  let lastAnnouncedModel: string | undefined
  let latestMine: HTMLElement | undefined
  let latestAnswer: HTMLElement | undefined
  let pendingMine: HTMLElement | undefined
  let pendingMineText = ''
  let pendingAnswer: HTMLElement | undefined
  let pendingStepsEl: HTMLElement | undefined
  let pendingViews: PendingStepView[] = []
  let pendingFallbackLine: HTMLElement | undefined
  let pendingFallbackElapsed: HTMLElement | undefined
  let pendingPartial: HTMLElement | undefined
  let pendingRecords: LiveRecord[] = []
  let pendingStartedAt = 0
  let wasPending = false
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

  function isAtEnd(): boolean {
    return node.scrollHeight - node.scrollTop - node.clientHeight < 40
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
      if (record.fallback) ms = pendingStartedAt > 0 ? Math.max(0, now - pendingStartedAt) : 0
      else if (record.at > 0) ms += Math.max(0, now - record.at)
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
    pendingPartial = undefined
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

  function questionNode(question: string, webAllowed: boolean): HTMLElement {
    if (webAllowed) return el('div', 'inquiry-allowed', INQUIRY_COPY.webAllowed)
    return labelled('div', 'mine inquiry-mine', INQUIRY_COPY.mine, question)
  }

  function reconcileHistory(): { attempt?: InquiryAttempt; decline?: boolean } {
    const added: { attempt?: InquiryAttempt; decline?: boolean } = {}
    const items = session.history
    let cut = Math.min(rendered.length, items.length)
    for (let i = 0; i < rendered.length && i < items.length; i++) {
      if ((rendered[i] as RenderedHistoryEntry).id !== (items[i] as InquiryHistoryItem).id) {
        cut = i
        break
      }
    }
    if (cut < rendered.length) {
      for (let i = cut; i < rendered.length; i++) {
        const entry = rendered[i]
        if (!entry) continue
        for (let n = 0; n < entry.nodes.length; n++) removeNode(entry.nodes[n])
      }
      rendered.length = cut
    }
    let turnCount = 0
    for (let i = 0; i < rendered.length; i++) if ((rendered[i] as RenderedHistoryEntry).kind === 'turn') turnCount++
    for (let i = rendered.length; i < items.length; i++) {
      const item = items[i] as InquiryHistoryItem
      if (item.kind === 'turn') {
        const turn = item.turn
        let mine: HTMLElement | undefined
        if (!turn.webDeclined) {
          mine = questionNode(turn.question, turn.webAllowed)
          log.appendChild(mine)
        }
        const answer = createAnswer(turn, turnCount, actions, session, selection)
        log.appendChild(answer)
        rendered.push({ id: item.id, kind: 'turn', nodes: mine ? [mine, answer] : [answer], mine: mine, answer: answer })
        if (turn.webDeclined && !declinedAnnounced[item.id]) {
          declinedAnnounced[item.id] = true
          if (historyReady) added.decline = true
        }
        turnCount++
      } else {
        const attempt = item.attempt
        const question = questionNode(attempt.question, attempt.webAllowed)
        log.appendChild(question)
        const notice = inquiryNotice(attempt.failure, session.selectedModel, session.modelOptions)
        const compact = !(i === items.length - 1 && !session.pending)
        const built = createAttemptAnswer(attempt, i, sentContext(session, turnCount), notice, compact, actions)
        log.appendChild(built.node)
        rendered.push({
          id: item.id,
          kind: 'attempt',
          nodes: [question, built.node],
          mine: question,
          answer: built.node,
          attempt: attempt,
          noticeNode: built.noticeNode,
          noticeSignature: noticeSignature(notice, compact)
        })
        if (!interruptedAnnounced[item.id]) {
          interruptedAnnounced[item.id] = true
          if (historyReady) added.attempt = attempt
        }
      }
    }
    latestMine = undefined
    latestAnswer = undefined
    for (let i = 0; i < rendered.length; i++) {
      const entry = rendered[i] as RenderedHistoryEntry
      if (entry.mine) latestMine = entry.mine
      if (entry.answer) latestAnswer = entry.answer
    }
    for (let i = 0; i < rendered.length && i < items.length; i++) {
      const entry = rendered[i] as RenderedHistoryEntry
      if (entry.kind !== 'attempt' || !entry.attempt) continue
      const compact = !(i === items.length - 1 && !session.pending)
      const notice = inquiryNotice(entry.attempt.failure, session.selectedModel, session.modelOptions)
      const signature = noticeSignature(notice, compact)
      if (signature === entry.noticeSignature && entry.noticeNode && entry.noticeNode.parentNode) continue
      const next = createAttemptNotice(notice, compact, actions)
      if (entry.noticeNode && entry.noticeNode.parentNode) entry.noticeNode.parentNode.replaceChild(next, entry.noticeNode)
      else if (entry.answer) entry.answer.appendChild(next)
      entry.noticeNode = next
      entry.noticeSignature = signature
    }
    historyReady = true
    return added
  }

  function syncWebSkipped(): void {
    const items = session.history
    const seen: { [id: string]: boolean } = {}
    for (let i = 0; i < rendered.length && i < items.length; i++) {
      const entry = rendered[i] as RenderedHistoryEntry
      const item = items[i] as InquiryHistoryItem
      if (entry.kind !== 'turn' || item.kind !== 'turn' || !item.turn.webSkipped || !entry.answer) continue
      const key = String(item.id)
      seen[key] = true
      if (!skippedNodes[key]) {
        const line = el('p', 'small inquiry-web-skipped', INQUIRY_CONTINUITY_COPY.webSkippedLine)
        entry.answer.appendChild(line)
        skippedNodes[key] = line
      }
    }
    for (const key in skippedNodes) {
      if (seen[key]) continue
      removeNode(skippedNodes[key])
      delete skippedNodes[key]
    }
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
    pendingPartial = undefined
    return answer
  }

  function ensurePendingMine(): void {
    const text = session.pendingWeb ? '' : session.pendingQuestion
    if (!text) {
      removeNode(pendingMine)
      pendingMine = undefined
      pendingMineText = ''
      return
    }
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

  function updatePendingPartial(): void {
    const text = session.pendingPartial
    if (!text) {
      removeNode(pendingPartial)
      pendingPartial = undefined
      return
    }
    if (!pendingPartial) {
      pendingPartial = el('p', 'partial')
      if (pendingAnswer) pendingAnswer.appendChild(pendingPartial)
    }
    if (pendingPartial.textContent !== text) pendingPartial.textContent = text
  }

  function ensurePendingNodes(): void {
    if (pendingAnswer && pendingAnswer.parentNode !== log) clearPending()
    if (!pendingAnswer) {
      pendingAnswer = createPendingAnswer()
      log.appendChild(pendingAnswer)
    }
    ensurePendingMine()
    let turns = 0
    for (let i = 0; i < rendered.length; i++) if ((rendered[i] as RenderedHistoryEntry).kind === 'turn') turns++
    updatePendingSteps(sentContext(session, turns))
    updatePendingPartial()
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

  function draw(): void {
    const atEnd = isAtEnd()
    const nowPending = session.pending
    const endedPending = wasPending && !nowPending
    if (nowPending && !wasPending) pendingStartedAt = new Date().getTime()
    if (!nowPending) {
      pendingStartedAt = 0
      wasPending = false
      stopTick()
    } else {
      wasPending = true
    }
    const added = reconcileHistory()
    syncWebSkipped()
    if (nowPending) {
      ensurePendingNodes()
      removePermission()
      startTick()
      tickElapsed()
      announceRunningStep()
      if (atEnd && session.pendingPartial) node.scrollTop = Math.max(0, node.scrollHeight)
      return
    }
    clearPending()
    const items = session.history
    const last: InquiryHistoryItem | undefined = items.length > 0 ? items[items.length - 1] : undefined
    if (added.attempt) {
      const stoppedAttempt = added.attempt
      lastAnnounced = ''
      const notice = inquiryNotice(stoppedAttempt.failure, session.selectedModel, session.modelOptions)
      announce(inquiryInterruptedAnnouncement(stoppedAttempt, notice))
      node.scrollTop = Math.max(0, node.scrollHeight)
    } else if (endedPending && last && last.kind === 'turn') {
      const summary = inquiryStepsSummary(last.turn.steps, last.turn.sources, last.turn.elapsedMs)
      announce(INQUIRY_COPY.answerReady + (last.turn.steps.length > 0 ? '. ' + summary : ''))
    }
    if (added.decline) announce(INQUIRY_CONTINUITY_COPY.webDeclinedAnnouncement)
    const selected = session.selectedModel
    if (lastAnnouncedModel !== undefined && selected !== lastAnnouncedModel && last && last.kind === 'attempt') {
      announce(inquiryRetryWillUseAnnouncement(selected, session.modelOptions))
    }
    lastAnnouncedModel = selected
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
      if (permissionNeedsAnnounce) {
        announce(INQUIRY_COPY.permissionQuestion)
        permissionNeedsAnnounce = false
      }
    } else {
      removePermission()
    }
  }

  return {
    node: node,
    draw: draw,
    isAtEnd: isAtEnd,
    showLatest: function () {
      let target: HTMLElement | undefined
      if (session.pending) {
        target = !session.pendingWeb && pendingMine ? pendingMine : (pendingAnswer || pendingMine)
      } else {
        const items = session.history
        const last: InquiryHistoryItem | undefined = items.length > 0 ? items[items.length - 1] : undefined
        if (last && last.kind === 'attempt') {
          node.scrollTop = Math.max(0, node.scrollHeight)
          return
        }
        if (last && last.kind === 'turn' && last.turn.webDeclined) target = latestAnswer
        else target = latestMine
      }
      if (target) node.scrollTop = Math.max(0, target.offsetTop - 8)
    },
    destroy: stopTick
  }
}
