import { CLOSE_REVIEW_COPY } from '@stylistic/design'
import type { AppContext } from '../app/app.types'
import { createButton } from '../kit/button/button'
import { createBackdrop, createDialog } from '../kit/dialog/dialog'
import { closeReview } from '../appActions/appActions'

/** The dialog that asks whether to close the review, with its backdrop. */
export function appendDialog(ctx: AppContext, app: HTMLElement): void {
  const dismiss = function (): void {
    ctx.s.dialog = false
    ctx.render()
  }
  app.appendChild(createBackdrop({ onClick: dismiss }))
  const box = createDialog({
    title: CLOSE_REVIEW_COPY.title,
    paragraphs: [CLOSE_REVIEW_COPY.erases, CLOSE_REVIEW_COPY.keeps],
    actions: [
      createButton({ label: CLOSE_REVIEW_COPY.cancel, onClick: dismiss }),
      createButton({ label: CLOSE_REVIEW_COPY.label, variant: 'primary', onClick: function () { closeReview(ctx) } })
    ]
  })
  app.appendChild(box)
  const first = box.querySelector('button') as HTMLElement | null
  if (first) first.focus()
}