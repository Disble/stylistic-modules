import type { Item } from "../../domain/item/item.types"
import { inquiryModelGroups } from "@stylistic/core"
import type { InquirySession } from "@stylistic/core"
import { renderBadges } from "../card/card.helpers"
import { createButton } from "../kit/button/button"
import { el } from "../kit/dom/dom"
import { createIcon } from "../kit/icon/icon"
import { INQUIRY_COPY } from "./inquiry.constants"
import { createChevronRightIcon, createChevronUpIcon } from "./inquiry.icons"
import type { Reference } from "./inquiry.types"

/** One line whose first words only a screen reader hears. */
export function labelled(tag: string, className: string, label: string, text: string): HTMLElement {
  const node = el(tag, className)
  node.appendChild(el("span", "sr-only", label))
  node.appendChild(document.createTextNode(text))
  return node
}

/** Opens an http or https link in the system browser; any other link is ignored. */
export function openOriginalLink(url: string): void {
  if (!/^https?:\/\//i.test(url)) return
  if (typeof Office !== "undefined" && Office.context && Office.context.ui && typeof Office.context.ui.openBrowserWindow === "function") {
    Office.context.ui.openBrowserWindow(url)
    return
  }
  window.open(url, "_blank", "noopener")
}

/** The way back and the title. */
export function createHead(onBack: () => void): HTMLElement {
  const head = el("header", "consult-head inquiry-head")
  const back = createButton({ ariaLabel: INQUIRY_COPY.back, variant: "subtle", iconOnly: true, icon: createIcon({ name: "back", size: 20 }), onClick: onBack })
  back.setAttribute("title", INQUIRY_COPY.back)
  head.appendChild(back)
  head.appendChild(el("h1", "consult-title inquiry-title", INQUIRY_COPY.title))
  head.appendChild(el("span", "consult-head-end"))
  return head
}

/** The card the questions are about: whole at first, one line per text once it is collapsed. */
export function createReference(item: Item, onLayout: () => void): Reference {
  const suggestion = item.suggestion
  const isComment = suggestion.type === "comment-only"
  // An empty replacement deletes the text; a comment has no proposal at all.
  const proposed = suggestion.suggestedText || INQUIRY_COPY.removal
  const node = el("section", "ref inquiry-reference")
  const heading = el("h2", "ref-head")
  const toggle = el("button", "ref-toggle inquiry-toggle") as HTMLButtonElement
  toggle.setAttribute("type", "button")
  toggle.setAttribute("aria-controls", "inquiry-detail")
  const title = el("span", "ref-title inquiry-toggle-title", INQUIRY_COPY.reference)
  toggle.appendChild(title)
  const short = el("span", "ref-short inquiry-short")
  short.appendChild(el("span", "sr-only", INQUIRY_COPY.reference + ". "))
  short.appendChild(labelled("span", "old diff-original", INQUIRY_COPY.original, suggestion.anchor))
  if (!isComment) {
    short.appendChild(el("span", "sr-only", ". "))
    short.appendChild(labelled("span", "new diff-suggested", INQUIRY_COPY.proposal, proposed))
  }
  toggle.appendChild(short)
  toggle.appendChild(createChevronUpIcon())
  heading.appendChild(toggle)
  node.appendChild(heading)
  const detail = el("div", "ref-detail inquiry-detail")
  detail.id = "inquiry-detail"
  detail.appendChild(renderBadges(item))
  const originalGroup = el("div", "ref-group inquiry-ref-group")
  originalGroup.appendChild(el("div", "ref-label inquiry-ref-label", INQUIRY_COPY.originalLabel))
  originalGroup.appendChild(el("div", "old diff-original", suggestion.anchor))
  detail.appendChild(originalGroup)
  if (!isComment) {
    const proposalGroup = el("div", "ref-group inquiry-ref-group")
    proposalGroup.appendChild(el("div", "ref-label inquiry-ref-label", INQUIRY_COPY.proposalLabel))
    proposalGroup.appendChild(el("div", "new diff-suggested", proposed))
    detail.appendChild(proposalGroup)
  }
  detail.appendChild(el("div", "why card-justification", suggestion.justification))
  node.appendChild(detail)

  function setOpen(open: boolean): void {
    toggle.setAttribute("aria-expanded", open ? "true" : "false")
    detail.hidden = !open
    short.hidden = open
    title.hidden = !open
  }
  setOpen(true)
  toggle.addEventListener("click", function () {
    setOpen(detail.hidden)
    onLayout()
  })
  return { node: node, collapse: function () { setOpen(false) } }
}

/** The model selector: the Workflow default first, the other models under a temporary scope group. */
export function createModelSelect(session: InquirySession): HTMLSelectElement | undefined {
  if (session.modelOptions.length === 0) return undefined
  const groups = inquiryModelGroups(session.modelOptions)
  const select = el('select', 'select') as HTMLSelectElement
  select.setAttribute('aria-label', INQUIRY_COPY.model)
  let defaultId = ''
  for (let i = 0; i < session.modelOptions.length; i++) {
    const model = session.modelOptions[i]
    if (model && model.isDefault) defaultId = model.id
  }
  let first = ''
  for (let g = 0; g < groups.length; g++) {
    const group = groups[g]
    if (!group) continue
    const optgroup = document.createElement('optgroup')
    optgroup.setAttribute('label', group.label)
    for (let o = 0; o < group.options.length; o++) {
      const choice = group.options[o]
      if (!choice) continue
      const option = document.createElement('option')
      option.value = choice.id
      option.textContent = choice.label
      if (!first) first = choice.id
      optgroup.appendChild(option)
    }
    select.appendChild(optgroup)
  }
  const selected = session.selectedModel !== undefined ? session.selectedModel : first
  select.value = selected
  select.addEventListener('change', function () {
    session.chooseModel(select.value === defaultId ? undefined : select.value)
  })
  return select
}

/** Whether the selected model is a temporary one instead of the Workflow default. */
function isTemporaryModel(session: InquirySession): boolean {
  const selected = session.selectedModel
  if (selected === undefined) return false
  let defaultId = ''
  for (let i = 0; i < session.modelOptions.length; i++) {
    const model = session.modelOptions[i]
    if (model && model.isDefault) defaultId = model.id
  }
  return selected !== defaultId
}


/** Keeps the model selector and its temporary-scope line in step with the session. */
export function syncModelControls(select: HTMLSelectElement | undefined, scope: HTMLElement, session: InquirySession): void {
  if (!select) return
  if (select.disabled) select.disabled = false
  const first = select.options.length > 0 ? select.options[0] : undefined
  const desired = session.selectedModel !== undefined ? session.selectedModel : first ? first.value : ''
  if (select.value !== desired) select.value = desired
  scope.hidden = !isTemporaryModel(session)
}

/** Sends the focus to the right control when the one that had it disappeared during a wait. */
export function focusAfterWaitChange(
  session: InquirySession,
  conversationNode: HTMLElement,
  box: HTMLTextAreaElement,
  activeBefore: HTMLElement | null,
  wasPending: boolean
): void {
  if (!activeBefore || document.documentElement.contains(activeBefore)) return
  if (session.pending && !wasPending) {
    box.focus()
    return
  }
  if (session.pending || !wasPending) return
  const last = session.history.length > 0 ? session.history[session.history.length - 1] : undefined
  if (last && last.kind === 'attempt') {
    const retryButton = conversationNode.querySelector('[data-notice-action="retry"]') as HTMLElement | null
    if (retryButton) retryButton.focus()
    else box.focus()
    return
  }
  const summaries = conversationNode.querySelectorAll('.inquiry-answer .inquiry-summary')
  const summary = summaries.length > 0 ? summaries[summaries.length - 1] as HTMLElement : null
  if (summary) summary.focus()
  else box.focus()
}


/** The summary button and folded step list shared by answers and interrupted attempts. */
export function createActivityDisclosure(
  listId: string,
  icon: Element,
  label: string
): { summary: HTMLButtonElement; steps: HTMLElement } {
  const summary = el("button", "step-line summary inquiry-summary") as HTMLButtonElement
  summary.setAttribute("type", "button")
  summary.setAttribute("aria-expanded", "false")
  summary.setAttribute("aria-controls", listId)
  summary.appendChild(icon)
  summary.appendChild(el("span", "summary-label", label))
  summary.appendChild(createChevronRightIcon(12, "chevron"))
  const steps = el("div", "steps inquiry-steps")
  steps.id = listId
  steps.hidden = true
  summary.addEventListener("click", function () {
    const open = summary.getAttribute("aria-expanded") !== "true"
    summary.setAttribute("aria-expanded", open ? "true" : "false")
    steps.hidden = !open
  })
  return { summary: summary, steps: steps }
}
