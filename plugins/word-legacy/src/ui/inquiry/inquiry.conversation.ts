import { INQUIRY_COPY } from "./inquiry.constants"
import { el } from "../kit/dom/dom"
import { inquiryDuration, inquiryStepLabel } from "@stylistic/core"
import { createAvatar, createAnswer, createFinishedStep, createLiveLine, createWebPrompt, errorLine, removeNode, sentContext } from "./conversation.helpers"
import type { LiveRecord } from "./conversation.helpers"
import type { InquirySession } from "@stylistic/core"
import type { Conversation, ConversationActions } from "./inquiry.types"
import { labelled } from "./inquiry.helpers"

/**
 * The scrolling conversation. Answered exchanges are added once and stay; only the lines at the end change, so a
 * screen reader hears what is new and not the whole conversation again. The elapsed time of a running step is
 * updated in place and never redraws the panel or moves the focus.
 */
export function createConversation(session: InquirySession, actions: ConversationActions): Conversation {
  const node = el('div', 'consult-body inquiry-log')
  node.setAttribute('role', 'log')
  node.setAttribute('aria-label', INQUIRY_COPY.conversation)
  node.setAttribute('tabindex', '0')
  const log = el('div', 'log')
  node.appendChild(log)
  let drawn = 0
  let latestMine: HTMLElement | undefined
  let latestAnswer: HTMLElement | undefined
  let pendingNodes: HTMLElement[] = []
  let pendingMine: HTMLElement | undefined
  let pendingAnswer: HTMLElement | undefined
  let pendingRecords: LiveRecord[] = []
  let pendingSignature = ''
  let pendingStartedAt = 0
  let wasPending = false
  let errorNode: HTMLElement | undefined
  let errorText = ''
  let permissionNode: HTMLElement | undefined
  let permissionAnswer: HTMLElement | undefined
  let tick: number | undefined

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
    for (let i = 0; i < pendingNodes.length; i++) removeNode(pendingNodes[i])
    pendingNodes = []
    pendingMine = undefined
    pendingAnswer = undefined
    pendingRecords = []
    pendingSignature = ''
  }

  function removePermission(): void {
    removeNode(permissionNode)
    permissionNode = undefined
    permissionAnswer = undefined
  }

  function removeError(): void {
    removeNode(errorNode)
    errorNode = undefined
    errorText = ''
  }

  function pendingSignatureOf(): string {
    const head = (session.pendingWeb ? 'w' : 'q:' + session.draft.trim()) + '|' + session.pendingSteps.length
    const parts: string[] = [head]
    for (let i = 0; i < session.pendingSteps.length; i++) {
      const step = session.pendingSteps[i]
      if (!step) continue
      parts.push(step.kind + '|' + step.state + '|' + (step.query || '') + '|' + (step.result || '') + '|' + (step.state === 'running' ? '' : String(step.durationMs)))
    }
    return parts.join(';')
  }

  function createPendingAnswer(): { node: HTMLElement; records: LiveRecord[] } {
    const answer = el('div', 'answer inquiry-answer')
    const head = el('div', 'answer-head')
    head.appendChild(createAvatar())
    const activity = el('div', 'activity inquiry-activity')
    const steps = el('div', 'steps inquiry-steps')
    const records: LiveRecord[] = []
    const sent = sentContext(session, 0)
    let hasRunning = false
    for (let i = 0; i < session.pendingSteps.length; i++) {
      const step = session.pendingSteps[i]
      if (!step) continue
      if (step.state === 'running') {
        hasRunning = true
        const built = createLiveLine(inquiryStepLabel(step), inquiryDuration(step.durationMs))
        steps.appendChild(built.line)
        records.push({ elapsed: built.elapsed, index: i, base: step.durationMs, at: session.pendingStepsAt, fallback: false })
      } else {
        const built = createFinishedStep(step, sent, 'inquiry-pending', i)
        steps.appendChild(built.line)
        if (built.detail) steps.appendChild(built.detail)
      }
    }
    if (!hasRunning) {
      const built = createLiveLine(INQUIRY_COPY.running, '0,0 s')
      steps.appendChild(built.line)
      records.push({ elapsed: built.elapsed, index: -1, base: 0, at: pendingStartedAt, fallback: true })
    }
    activity.appendChild(steps)
    head.appendChild(activity)
    answer.appendChild(head)
    return { node: answer, records: records }
  }

  function updatePendingRecords(): void {
    for (let i = 0; i < pendingRecords.length; i++) {
      const record = pendingRecords[i]
      if (!record) continue
      if (record.fallback) {
        record.base = 0
        record.at = pendingStartedAt
        continue
      }
      const step = session.pendingSteps[record.index]
      if (step) {
        record.base = step.durationMs
        record.at = session.pendingStepsAt
      }
    }
  }

  function draw(): void {
    const nowPending = session.pending
    if (nowPending && !wasPending) pendingStartedAt = new Date().getTime()
    if (!nowPending) {
      pendingStartedAt = 0
      wasPending = false
    } else {
      wasPending = true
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
      const answer = createAnswer(turn, drawn, actions, session)
      log.appendChild(answer)
      latestAnswer = answer
    }
    if (session.pending) {
      const signature = pendingSignatureOf()
      if (signature !== pendingSignature || pendingNodes.length === 0 || (pendingNodes[0] && pendingNodes[0].parentNode !== log)) {
        clearPending()
        if (!session.pendingWeb) {
          pendingMine = labelled('div', 'mine inquiry-mine', INQUIRY_COPY.mine, session.draft.trim())
          log.appendChild(pendingMine)
          pendingNodes.push(pendingMine)
          latestMine = pendingMine
        }
        const built = createPendingAnswer()
        pendingAnswer = built.node
        pendingNodes.push(pendingAnswer)
        pendingRecords = built.records
        pendingSignature = signature
        log.appendChild(pendingAnswer)
      } else {
        updatePendingRecords()
      }
      removeError()
      removePermission()
      startTick()
      tickElapsed()
    } else {
      clearPending()
      stopTick()
      if (session.error) {
        if (!errorNode || errorText !== session.error) {
          removeError()
          errorNode = errorLine(session.error)
          errorText = session.error
          log.appendChild(errorNode)
        }
      } else {
        removeError()
      }
      if (session.canAllowWeb && latestAnswer) {
        if (!permissionNode || permissionAnswer !== latestAnswer) {
          removePermission()
          permissionNode = createWebPrompt(actions)
          permissionAnswer = latestAnswer
          latestAnswer.appendChild(permissionNode)
        }
      } else {
        removePermission()
      }
    }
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
    }
  }
}
