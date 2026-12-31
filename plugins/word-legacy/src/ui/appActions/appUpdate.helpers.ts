import type { AppContext } from '../app/app.types'
import type { ProposalOrigin } from '@stylistic/core'
import type { Item } from '../../domain/item/item.types'
import { proposalText } from '../../flow/flow.helpers'
import { getFlow } from './appActions'
import { closeInquiry } from '../inquiryActions/inquiryActions.helpers'
import {
  CANCELLED_EDIT_ANNOUNCEMENT,
  CONFLICT_UPDATE_MESSAGE,
  FAILED_UPDATE_MESSAGE,
  RESTORED_PROPOSAL_ANNOUNCEMENT,
  SAVED_PROPOSAL_ANNOUNCEMENT
} from '../../domain/updateMessages/updateMessages.constants'

/** Finds a card of the current review by suggestion id. */
function findCard(ctx: AppContext, id: string): Item | undefined {
  const items = ctx.s.current.items
  for (let i = 0; i < items.length; i++) if ((items[i] as Item).suggestion.id === id) return items[i]
  return undefined
}

/** Puts the focus in a card's proposal field at the end of its text. */
function focusProposalField(root: HTMLElement, id: string): void {
  const card = root.querySelector('[data-suggestion-id="' + id + '"]')
  if (!card) return
  const field = card.querySelector('.field textarea') as HTMLTextAreaElement | null
  if (!field) return
  field.focus()
  const end = field.value.length
  if (typeof field.setSelectionRange === 'function') field.setSelectionRange(end, end)
}

/** Puts the focus on a card's Editar button. */
function focusEditButton(root: HTMLElement, id: string): void {
  const card = root.querySelector('[data-suggestion-id="' + id + '"]')
  if (!card) return
  const button = card.querySelector('.card-edit') as HTMLElement | null
  if (button) button.focus()
}

/** Opens the proposal field with the proposal the card currently shows. */
export function editCard(ctx: AppContext, id: string): void {
  const item = findCard(ctx, id)
  if (!item || !ctx.s.canUpdate) return
  ctx.s.editing[id] = { text: proposalText(item.suggestion) }
  ctx.s.announcement = undefined
  ctx.render()
  focusProposalField(ctx.root, id)
}

/** Closes the inquiry and opens the card's proposal field with an alternative's text. */
export function useAlternative(ctx: AppContext, id: string, text: string): void {
  if (!ctx.s.canUpdate) return
  closeInquiry(ctx)
  ctx.s.editing[id] = { text: text, origin: 'alternative' }
  ctx.s.announcement = undefined
  ctx.render()
  focusProposalField(ctx.root, id)
}

/** Keeps what the author writes in the open field without redrawing the card. */
export function inputProposal(ctx: AppContext, id: string, text: string): void {
  const edit = ctx.s.editing[id]
  if (!edit) return
  edit.text = text
}

/** Closes the field without writing. */
export function cancelEdit(ctx: AppContext, id: string): void {
  if (!ctx.s.editing[id] || ctx.s.updating[id]) return
  delete ctx.s.editing[id]
  ctx.s.announcement = { id: id, text: CANCELLED_EDIT_ANNOUNCEMENT }
  ctx.render()
  focusEditButton(ctx.root, id)
}

/** Saves the proposal through the flow, keeping the suggestion pending. */
export function saveProposal(ctx: AppContext, id: string): void {
  const edit = ctx.s.editing[id]
  if (!edit || ctx.s.updating[id]) return
  const text = edit.text
  if (text.replace(/^\s+|\s+$/g, '').length === 0) return
  const item = findCard(ctx, id)
  if (!item) return
  const current = proposalText(item.suggestion)
  if (text === current) {
    delete ctx.s.editing[id]
    ctx.render()
    focusEditButton(ctx.root, id)
    return
  }
  const initial = item.initialText !== undefined ? item.initialText : current
  const origin: ProposalOrigin = edit.origin === 'alternative' || item.origin === 'alternative' ? 'alternative' : 'author'
  sendUpdate(ctx, id, text, origin, text === initial)
}

/** Puts the initial proposal back through the same operation. */
export function restoreProposal(ctx: AppContext, id: string): void {
  if (ctx.s.updating[id]) return
  const item = findCard(ctx, id)
  if (!item || item.initialText === undefined) return
  sendUpdate(ctx, id, item.initialText, undefined, true)
}

/** Writes the outcome of one update and its focus into the pane. */
function finishUpdate(ctx: AppContext, id: string, text: string, restored: boolean, outcome: { status: string; text?: string }): void {
  delete ctx.s.updating[id]
  if (outcome.status === 'updated') {
    delete ctx.s.editing[id]
    ctx.s.announcement = { id: id, text: restored ? RESTORED_PROPOSAL_ANNOUNCEMENT : SAVED_PROPOSAL_ANNOUNCEMENT }
    ctx.render()
    focusEditButton(ctx.root, id)
    return
  }
  const note = outcome.status === 'conflict' ? CONFLICT_UPDATE_MESSAGE : FAILED_UPDATE_MESSAGE
  const edit = ctx.s.editing[id]
  if (edit) ctx.s.editing[id] = { text: text, origin: edit.origin, note: note }
  else ctx.s.resolutionNotes[id] = note
  ctx.render()
  if (edit) focusProposalField(ctx.root, id)
  else focusEditButton(ctx.root, id)
}

/** Queues one proposal update behind every resolution, with duplicate clicks ignored. */
function sendUpdate(ctx: AppContext, id: string, text: string, origin: ProposalOrigin | undefined, restored: boolean): void {
  ctx.s.updating[id] = true
  ctx.s.queue = ctx.s.queue.then(function () {
    const flow = getFlow(ctx)
    const update = flow.updateSuggestion
    if (!update) {
      finishUpdate(ctx, id, text, restored, { status: 'failed' })
      return
    }
    return update.call(flow, id, text, origin).then(function (outcome) {
      finishUpdate(ctx, id, text, restored, outcome)
    }, function () {
      finishUpdate(ctx, id, text, restored, { status: 'failed' })
    })
  })
}
