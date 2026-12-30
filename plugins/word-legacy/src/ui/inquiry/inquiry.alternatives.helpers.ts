import { wordChangeSegments } from '@stylistic/core'
import type { InquiryAlternative } from '@stylistic/core'
import { createButton } from '../kit/button/button'
import { clear, el } from '../kit/dom/dom'
import { INQUIRY_COPY } from './inquiry.constants'
import { createChevronRightIcon } from './inquiry.icons'
import type { BaseId, BaseOption, AlternativeActions } from './inquiry.alternatives.types'
import { USE_ALTERNATIVE_LABEL } from '../../domain/updateMessages/updateMessages.constants'

/** Writes one change with its screen-reader wording around the visible text. */
function appendChange(parent: HTMLElement, tag: string, label: string, text: string): void {
  const node = el(tag)
  node.appendChild(el('span', 'sr-only', '[' + label + ': '))
  node.appendChild(document.createTextNode(text))
  node.appendChild(el('span', 'sr-only', ']'))
  parent.appendChild(node)
}

/** One option box with its intent, full text and, when the card has bases, its comparison. */
export function createAlternativeOption(option: InquiryAlternative, bases: BaseOption[], turnIndex: number, optionIndex: number, actions?: AlternativeActions): HTMLElement {
  const item = el('li', 'alt inquiry-alt')
  const intentId = 'inquiry-intent-' + turnIndex + '-' + optionIndex
  const intent = el('p', 'small inquiry-alt-intent', option.intent)
  intent.id = intentId
  item.appendChild(intent)
  item.appendChild(el('p', 'new inquiry-alt-text', option.text))
  if (actions && actions.canUse && actions.onUse) {
    const use = createButton({
      label: USE_ALTERNATIVE_LABEL,
      block: true,
      onClick: function () { (actions.onUse as (text: string) => void)(option.text) }
    })
    use.className += ' use-alternative'
    use.setAttribute('aria-describedby', intentId)
    item.appendChild(use)
  }
  if (bases.length === 0) return item
  const wrap = el('div', 'inquiry-alt-diff')
  let open = false
  let chosen: BaseId = 'original'
  for (let index = 0; index < bases.length; index++) {
    const base = bases[index]
    if (base && base.id === 'suggested') chosen = 'suggested'
  }
  const diffId = 'inquiry-diff-' + turnIndex + '-' + optionIndex
  const diff = el('div', 'diff inquiry-diff')
  diff.id = diffId
  diff.hidden = true
  const toggle = createButton({
    label: INQUIRY_COPY.alternativesToggle,
    variant: 'subtle',
    block: true,
    onClick: function () {
      open = !open
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false')
      diff.hidden = !open
    }
  })
  toggle.className += ' diff-toggle inquiry-diff-toggle'
  toggle.setAttribute('aria-expanded', 'false')
  toggle.setAttribute('aria-controls', diffId)
  toggle.setAttribute('aria-describedby', intentId)
  toggle.appendChild(createChevronRightIcon(20, 'chevron'))
  const basesGroup = el('div', 'bases inquiry-bases')
  basesGroup.setAttribute('role', 'group')
  basesGroup.setAttribute('aria-label', INQUIRY_COPY.alternativesCompare)
  basesGroup.appendChild(el('div', 'small inquiry-bases-label', INQUIRY_COPY.alternativesCompare))
  const diffText = el('p', 'diff-text inquiry-diff-text')
  const chips: { id: BaseId; button: HTMLButtonElement }[] = []

  function baseText(id: BaseId): string {
    for (let index = 0; index < bases.length; index++) {
      const base = bases[index]
      if (base && base.id === id) return base.text
    }
    return ''
  }

  function renderDiff(): void {
    clear(diffText)
    const segments = wordChangeSegments(baseText(chosen), option.text)
    for (let index = 0; index < segments.length; index++) {
      const segment = segments[index]
      if (!segment) continue
      if (segment.kind === 'equal') diffText.appendChild(document.createTextNode(segment.text))
      else if (segment.kind === 'removed') appendChange(diffText, 'del', INQUIRY_COPY.alternativeRemoved, segment.text)
      else appendChange(diffText, 'ins', INQUIRY_COPY.alternativeAdded, segment.text)
    }
  }

  for (let index = 0; index < bases.length; index++) {
    const base = bases[index] as BaseOption
    const chip = el('button', 'chip inquiry-chip') as HTMLButtonElement
    chip.setAttribute('type', 'button')
    chip.textContent = base.label
    chip.setAttribute('aria-pressed', base.id === chosen ? 'true' : 'false')
    chip.addEventListener('click', function () {
      chosen = base.id
      for (let at = 0; at < chips.length; at++) {
        const entry = chips[at]
        if (entry) entry.button.setAttribute('aria-pressed', entry.id === chosen ? 'true' : 'false')
      }
      renderDiff()
    })
    chips.push({ id: base.id, button: chip })
    basesGroup.appendChild(chip)
  }
  renderDiff()
  diff.appendChild(basesGroup)
  diff.appendChild(diffText)
  wrap.appendChild(toggle)
  wrap.appendChild(diff)
  item.appendChild(wrap)
  return item
}
