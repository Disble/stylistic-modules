import { ItemView, setIcon } from 'obsidian'
import type { WorkspaceLeaf } from 'obsidian'
import {
  ANALYSIS_ERROR_COPY,
  ANALYZE_BUTTON_COPY,
  CANCEL_COPY,
  CANCEL_HINTS,
  CLOSE_REVIEW_COPY,
  COMMENT_ACTION_COPY,
  COMMENT_BADGE_LABEL,
  DISCARD_ALL_LABEL,
  DISCARD_COPY,
  FEEDBACK_COPY,
  FEEDBACK_TOGGLE_ARIA_LABELS,
  GROUP_TITLES,
  IDLE_HERO_COPY,
  NO_RESULTS_IN_FILTER_MESSAGE,
  NO_RESULTS_MESSAGE,
  REVIEW_FINISHED_LABEL,
  SEVERITY_LABELS,
  STATUS_ICON_LABELS,
  SUGGESTION_ACTION_COPY,
  UNDO_DISCARD_LABEL,
  buildFailureHeadline,
  buildSeverityAriaLabel,
  buildSelectionPreviewLabel
} from '@stylistic/design'
import { chipsOf, countCards, visibleCards } from '../filters/filters'
import type { Filter } from '../filters/filters.types'
import type { Card, Review } from '../review/review.types'
import type { Session, SelectionPreview, SessionState } from '../session/session.types'
import { IDLE_SUBTITLE, PANE_ICON, PANE_NAME, PANE_VIEW_TYPE, TEXT_LABELS } from './pane.constants'
import { CloseReviewModal } from '../closeReviewModal/closeReviewModal'
import { categoryLabel, groupCards, isFinished, noticeOf } from './pane.helpers'

/** The side pane: the analyse button and one card per suggestion of the open note. */
export class StylisticPane extends ItemView {
  /** The feedback box of each card: whether it is open and what the author has typed. Kept here because the pane redraws itself. */
  /** Whether the author pressed cancel and is being asked to confirm. */
  private askingCancel = false
  private readonly feedback = new Map<string, { open: boolean; text: string }>()

  constructor(leaf: WorkspaceLeaf, private readonly session: Session) {
    super(leaf)
  }

  getViewType(): string {
    return PANE_VIEW_TYPE
  }

  getDisplayText(): string {
    return PANE_NAME
  }

  getIcon(): string {
    return PANE_ICON
  }

  async onOpen(): Promise<void> {
    this.register(this.session.subscribe(() => this.render()))
    this.render()
  }

  private render(): void {
    const state = this.session.state()
    const root = this.contentEl
    root.empty()
    root.addClass('stylistic-pane')

    this.renderAnalyse(root, state.busy)
    if (state.selection) this.renderSelection(root, state.selection)
    const said = this.renderNotice(root, state)
    this.renderBody(root, state, said)
    if (state.undo) this.renderUndo(root, state.undo.message)
  }

  /** The failure with its retry, or the plain notice; says whether it showed anything. */
  private renderNotice(root: HTMLElement, state: SessionState): boolean {
    if (state.failure) return this.renderFailure(root, state.failure)
    const notice = noticeOf(state.message, state.tokenMissing)
    if (notice) root.createEl('p', { cls: 'stylistic-message', text: notice })
    return notice !== undefined
  }

  private renderBody(root: HTMLElement, state: SessionState, said: boolean): void {
    if (state.review) this.renderReview(root, state.review, state.filter)
    else if (!said) root.createEl('p', { cls: 'stylistic-idle', text: `${IDLE_HERO_COPY.title}. ${IDLE_SUBTITLE}` })
  }

  private renderAnalyse(root: HTMLElement, busy: boolean): void {
    const analyse = root.createEl('button', { cls: 'mod-cta stylistic-analyse', text: busy ? ANALYZE_BUTTON_COPY.loadingLabel : ANALYZE_BUTTON_COPY.label })
    analyse.disabled = busy
    analyse.addEventListener('click', () => void this.session.analyse())
    if (busy) this.renderCancel(root)
    else this.askingCancel = false
  }

  /** The cancel button of an analysis in progress; it asks to confirm because what was corrected so far is lost. */
  private renderCancel(root: HTMLElement): void {
    const ask = (asking: boolean) => async (): Promise<void> => {
      this.askingCancel = asking
      this.render()
    }
    if (!this.askingCancel) return this.button(root, CANCEL_COPY.ask, CANCEL_COPY.ask, ask(true))
    root.createEl('p', { cls: 'stylistic-reason', text: CANCEL_HINTS.beforeMarking.confirm })
    const row = root.createDiv({ cls: 'stylistic-actions' })
    this.button(row, CANCEL_COPY.keepWaiting, CANCEL_COPY.keepWaiting, ask(false))
    this.button(row, CANCEL_COPY.confirm, CANCEL_COPY.confirm, async () => (this.session.cancel(), ask(false)()), 'mod-warning')
  }

  private renderFailure(root: HTMLElement, failure: NonNullable<SessionState['failure']>): boolean {
    const copy = failure.retry === 'query' ? ANALYSIS_ERROR_COPY.retryQuery : ANALYSIS_ERROR_COPY.retryAnalysis
    const box = root.createDiv({ cls: 'stylistic-failure', attr: { role: 'alert' } })
    box.createEl('strong', { text: copy.title })
    box.createEl('p', { cls: 'stylistic-message', text: failure.message })
    box.createEl('p', { cls: 'stylistic-reason', text: copy.guidance })
    this.button(box, copy.actionLabel, copy.actionLabel, () => this.session.retry(), 'mod-cta')
    return true
  }

  private renderSelection(root: HTMLElement, selection: SelectionPreview): void {
    root.createDiv({ cls: 'stylistic-selection', text: buildSelectionPreviewLabel(selection.chars), attr: { title: `“${selection.preview}”`, role: 'status' } })
  }

  private renderReview(root: HTMLElement, review: Review, filter: Filter): void {
    if (review.cards.length === 0) return void root.createEl('p', { text: NO_RESULTS_MESSAGE })
    this.renderChips(root, review.cards, filter)
    const shown = visibleCards(review.cards, filter)
    if (shown.length === 0) return void root.createEl('p', { text: NO_RESULTS_IN_FILTER_MESSAGE })
    this.renderGroups(root, shown)
    if (isFinished(review.cards)) this.renderFinished(root)
  }

  /** Said once nothing is left to review: the review can be closed, which erases its cards. */
  private renderFinished(root: HTMLElement): void {
    const footer = root.createDiv({ cls: 'stylistic-finished' })
    footer.createSpan({ text: REVIEW_FINISHED_LABEL })
    this.button(footer, CLOSE_REVIEW_COPY.label, CLOSE_REVIEW_COPY.label, async () => new CloseReviewModal(this.app, () => void this.session.closeReview()).open())
  }

  private renderGroups(root: HTMLElement, shown: Card[]): void {
    const groups = groupCards(shown)
    for (const [key, cards] of [['active', groups.active], ['processed', groups.processed], ['failed', groups.failed]] as const) {
      if (cards.length > 0) this.renderGroup(root, key, cards)
    }
  }

  private renderGroup(root: HTMLElement, key: keyof typeof GROUP_TITLES, cards: Card[]): void {
    const head = root.createDiv({ cls: 'stylistic-group-head' })
    head.createEl('h4', { text: GROUP_TITLES[key] })
    if (key === 'failed') this.button(head, DISCARD_ALL_LABEL, DISCARD_ALL_LABEL, () => this.session.discardFailures())
    cards.forEach((card) => this.renderCard(root, card))
  }

  private renderUndo(root: HTMLElement, message: string): void {
    const toast = root.createDiv({ cls: 'stylistic-toast', attr: { role: 'status' } })
    toast.createSpan({ text: message })
    this.button(toast, UNDO_DISCARD_LABEL, UNDO_DISCARD_LABEL, () => this.session.undoDiscard())
  }

  private renderChips(root: HTMLElement, cards: Card[], filter: Filter): void {
    const bar = root.createDiv({ cls: 'stylistic-chips' })
    for (const chip of chipsOf(countCards(cards))) {
      const button = bar.createEl('button', { cls: `stylistic-chip${chip.filter === filter ? ' is-active' : ''}`, attr: { 'aria-label': chip.ariaLabel, 'aria-pressed': String(chip.filter === filter) } })
      button.createSpan({ text: chip.label })
      button.createSpan({ cls: 'stylistic-chip-count', text: String(chip.count) })
      button.addEventListener('click', () => this.session.setFilter(chip.filter))
    }
  }

  private renderCard(parent: HTMLElement, card: Card): void {
    const el = parent.createDiv({ cls: `stylistic-card is-${card.status}` })
    const head = el.createDiv({ cls: 'stylistic-card-head' })
    head.createSpan({ cls: 'stylistic-category', text: categoryLabel(card.category) })
    this.renderBadges(head, card)
    if (card.status === 'not-applied') this.renderNotApplied(el, card)
    else this.renderSuggestion(el, card)
  }

  private renderBadges(head: HTMLElement, card: Card): void {
    if (card.severity && card.status !== 'not-applied') head.createSpan({ cls: `stylistic-severity is-${card.severity}`, text: SEVERITY_LABELS[card.severity], attr: { 'aria-label': buildSeverityAriaLabel(SEVERITY_LABELS[card.severity]) } })
    if (card.type === 'comment-only') head.createSpan({ cls: 'stylistic-badge', text: COMMENT_BADGE_LABEL })
  }

  private renderNotApplied(el: HTMLElement, card: Card): void {
    el.createEl('strong', { text: buildFailureHeadline(card.failure?.reason === 'not-found', card.anchor) })
    if (card.failure?.message) el.createDiv({ cls: 'stylistic-reason', text: card.failure.message })
    this.button(el.createDiv({ cls: 'stylistic-actions' }), DISCARD_COPY.label, DISCARD_COPY.ariaLabel, () => this.session.discard(card.id))
  }

  private renderSuggestion(el: HTMLElement, card: Card): void {
    this.renderTexts(el, card)
    el.createDiv({ cls: 'stylistic-justification', text: card.justification })
    if (card.status === 'pending') this.renderPendingActions(el, card)
    else el.createDiv({ cls: 'stylistic-status', text: STATUS_ICON_LABELS[card.status as 'accepted' | 'rejected'] })
  }

  private renderTexts(el: HTMLElement, card: Card): void {
    const shown = card.original ?? card.anchor
    if (card.proposed === undefined) return this.text(el, 'stylistic-anchor', undefined, shown)
    this.text(el, 'stylistic-original', TEXT_LABELS.original, shown)
    this.text(el, 'stylistic-proposed', TEXT_LABELS.proposed, card.proposed)
  }

  private text(parent: HTMLElement, cls: string, label: string | undefined, value: string): void {
    const line = parent.createDiv({ cls: 'stylistic-text' })
    if (label) line.createSpan({ cls: 'stylistic-label', text: `${label}: ` })
    line.createSpan({ cls, text: value })
  }

  private renderPendingActions(el: HTMLElement, card: Card): void {
    el.addClass('is-clickable')
    el.addEventListener('click', () => this.session.reveal(card.id))
    const actions = el.createDiv({ cls: 'stylistic-actions' })
    const comment = card.type === 'comment-only'
    const labels = comment ? COMMENT_ACTION_COPY : SUGGESTION_ACTION_COPY
    const settle = (run: (id: string, text: string | undefined) => Promise<void>) => async (): Promise<void> => {
      const text = this.feedback.get(card.id)?.text
      this.feedback.delete(card.id)
      await run(card.id, text)
    }
    this.button(actions, labels.accept, labels.acceptAriaLabel, settle((id, text) => this.session.accept(id, text)), 'mod-cta')
    this.button(actions, labels.reject, labels.rejectAriaLabel, settle((id, text) => this.session.reject(id, text)))
    this.renderFeedback(el, actions, card)
  }

  private renderFeedback(el: HTMLElement, actions: HTMLElement, card: Card): void {
    const box = this.feedback.get(card.id) ?? { open: false, text: '' }
    const toggle = actions.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': box.open ? FEEDBACK_TOGGLE_ARIA_LABELS.open : FEEDBACK_TOGGLE_ARIA_LABELS.closed, 'aria-expanded': String(box.open) } })
    setIcon(toggle, 'message-square')
    toggle.addEventListener('click', (event) => {
      event.stopPropagation()
      this.feedback.set(card.id, { ...box, open: !box.open })
      this.render()
    })
    if (!box.open) return
    const area = el.createEl('textarea', { cls: 'stylistic-feedback', attr: { 'aria-label': FEEDBACK_COPY.ariaLabel, placeholder: FEEDBACK_COPY.placeholder }, text: box.text })
    area.addEventListener('click', (event) => event.stopPropagation())
    area.addEventListener('input', () => this.feedback.set(card.id, { open: true, text: area.value }))
  }

  private button(parent: HTMLElement, label: string, aria: string, run: () => Promise<void>, cls = ''): void {
    const button = parent.createEl('button', { cls, text: label, attr: { 'aria-label': aria } })
    button.addEventListener('click', (event) => {
      event.stopPropagation()
      void run()
    })
  }
}
