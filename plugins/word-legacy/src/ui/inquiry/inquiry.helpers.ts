import type { Item } from "../../domain/item/item.types"
import type { InquirySession } from "@stylistic/core"
import { createSelect } from "../kit/select/select"
import { renderBadges } from "../card/card.helpers"
import { createButton } from "../kit/button/button"
import { el } from "../kit/dom/dom"
import { createIcon } from "../kit/icon/icon"
import { INQUIRY_COPY } from "./inquiry.constants"
import { createChevronUpIcon } from "./inquiry.icons"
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

/** The model selector, drawn only when the hub announced models. */
export function createModelSelect(session: InquirySession): HTMLSelectElement | undefined {
  if (session.modelOptions.length === 0) return undefined
  const choices: { value: string; label: string }[] = []
  let initial = ''
  for (let i = 0; i < session.modelOptions.length; i++) {
    const model = session.modelOptions[i]
    if (!model) continue
    if (i === 0) initial = model.id
    choices.push({
      value: model.id,
      label: model.name + (model.isDefault ? INQUIRY_COPY.modelDefault : '')
    })
  }
  return createSelect({
    ariaLabel: INQUIRY_COPY.model,
    choices: choices,
    value: session.selectedModel !== undefined ? session.selectedModel : initial,
    onChange: function (value) {
      let isDefault = false
      for (let i = 0; i < session.modelOptions.length; i++) {
        const model = session.modelOptions[i]
        if (model && model.id === value && model.isDefault) isDefault = true
      }
      if (isDefault) session.chooseModel(undefined)
      else session.chooseModel(value)
    }
  })
}
