import type { FlowState } from '../../flow/flow.types'
import type { Item } from '../../domain/item/item.types'

/** What a card draws. */
export interface CardView {
  state: FlowState
  item: Item
  /** Word has not confirmed the resolution yet. */
  resolving: boolean
  navigationNote?: string
  resolutionNote?: string
  feedbackOpen: boolean
  feedbackComment: string
  /** The hub answers editorial questions for this pane. */
  canInquire: boolean
  /** Whether the flow can update pending proposals. */
  canUpdate: boolean
  /** The proposal field is open. */
  editing: boolean
  editText: string
  editNote?: string
  /** A proposal update for this card is waiting for Word. */
  updating: boolean
  /** One announcement made by a proposal action on this card. */
  announcement?: string
}

/** What a card reports back. */
export interface CardHandlers {
  onNavigate(id: string): void
  onResolve(id: string, action: 'accept' | 'reject'): void
  onToggleFeedback(id: string): void
  onFeedbackInput(id: string, text: string): void
  onDiscard(id: string): void
  onInquire(id: string): void
  onEdit(id: string): void
  onEditInput(id: string, text: string): void
  onSave(id: string): void
  onCancelEdit(id: string): void
  onRestore(id: string): void
}
