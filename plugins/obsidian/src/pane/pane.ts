import { ItemView } from 'obsidian'
import type { WorkspaceLeaf } from 'obsidian'
import {
  ANALYZE_BUTTON_COPY,
  COMMENT_ACTION_COPY,
  COMMENT_BADGE_LABEL,
  DISCARD_COPY,
  GROUP_TITLES,
  IDLE_HERO_COPY,
  NO_RESULTS_MESSAGE,
  STATUS_ICON_LABELS,
  SUGGESTION_ACTION_COPY,
  buildFailureHeadline
} from '@stylistic/design'
import type { Card, Review } from '../review/review.types'
import type { Session } from '../session/session.types'
import { IDLE_SUBTITLE, PANE_ICON, PANE_NAME, PANE_VIEW_TYPE, TEXT_LABELS } from './pane.constants'
import { categoryLabel, groupCards, noticeOf } from './pane.helpers'

/** The side pane: the analyse button and one card per suggestion of the open note. */
export class StylisticPane extends ItemView {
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
    const { busy, message, review, tokenMissing } = this.session.state()
    const root = this.contentEl
    root.empty()
    root.addClass('stylistic-pane')

    this.renderAnalyse(root, busy)
    const notice = noticeOf(message, tokenMissing)
    if (notice) root.createEl('p', { cls: 'stylistic-message', text: notice })
    if (review) this.renderReview(root, review)
    else if (!notice) root.createEl('p', { cls: 'stylistic-idle', text: `${IDLE_HERO_COPY.title}. ${IDLE_SUBTITLE}` })
  }

  private renderAnalyse(root: HTMLElement, busy: boolean): void {
    const analyse = root.createEl('button', { cls: 'mod-cta stylistic-analyse', text: busy ? ANALYZE_BUTTON_COPY.loadingLabel : ANALYZE_BUTTON_COPY.label })
    analyse.disabled = busy
    analyse.addEventListener('click', () => void this.session.analyse())
  }

  private renderReview(root: HTMLElement, review: Review): void {
    if (review.cards.length === 0) return void root.createEl('p', { text: NO_RESULTS_MESSAGE })
    const groups = groupCards(review.cards)
    for (const [key, cards] of [['active', groups.active], ['processed', groups.processed], ['failed', groups.failed]] as const) {
      if (cards.length === 0) continue
      root.createEl('h4', { text: GROUP_TITLES[key] })
      cards.forEach((card) => this.renderCard(root, card))
    }
  }

  private renderCard(parent: HTMLElement, card: Card): void {
    const el = parent.createDiv({ cls: `stylistic-card is-${card.status}` })
    const head = el.createDiv({ cls: 'stylistic-card-head' })
    head.createSpan({ cls: 'stylistic-category', text: categoryLabel(card.category) })
    if (card.type === 'comment-only') head.createSpan({ cls: 'stylistic-badge', text: COMMENT_BADGE_LABEL })
    if (card.status === 'not-applied') this.renderNotApplied(el, card)
    else this.renderSuggestion(el, card)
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
    if (!comment) this.button(actions, SUGGESTION_ACTION_COPY.accept, SUGGESTION_ACTION_COPY.acceptAriaLabel, () => this.session.accept(card.id), 'mod-cta')
    const reject = comment ? COMMENT_ACTION_COPY : SUGGESTION_ACTION_COPY
    this.button(actions, reject.reject, reject.rejectAriaLabel, () => this.session.reject(card.id))
  }

  private button(parent: HTMLElement, label: string, aria: string, run: () => Promise<void>, cls = ''): void {
    const button = parent.createEl('button', { cls, text: label, attr: { 'aria-label': aria } })
    button.addEventListener('click', (event) => {
      event.stopPropagation()
      void run()
    })
  }
}
