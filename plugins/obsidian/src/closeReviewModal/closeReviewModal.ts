import { Modal } from 'obsidian'
import type { App } from 'obsidian'
import { CLOSE_REVIEW_COPY } from '@stylistic/design'
import { CLOSE_REVIEW_KEEPS } from './closeReviewModal.constants'

/** The dialog that asks whether to close the review of the note: its cards are erased, the note is not touched. */
export class CloseReviewModal extends Modal {
  constructor(app: App, private readonly onConfirm: () => void) {
    super(app)
  }

  onOpen(): void {
    const { contentEl } = this
    contentEl.createEl('h3', { text: CLOSE_REVIEW_COPY.title })
    contentEl.createEl('p', { text: CLOSE_REVIEW_COPY.erases })
    contentEl.createEl('p', { text: CLOSE_REVIEW_KEEPS })
    const actions = contentEl.createDiv({ cls: 'stylistic-actions' })
    actions.createEl('button', { text: CLOSE_REVIEW_COPY.cancel }).addEventListener('click', () => this.close())
    const confirm = actions.createEl('button', { cls: 'mod-warning', text: CLOSE_REVIEW_COPY.label })
    confirm.addEventListener('click', () => {
      this.close()
      this.onConfirm()
    })
  }

  onClose(): void {
    this.contentEl.empty()
  }
}
