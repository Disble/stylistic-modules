import type { InquiryCard, InquiryAlternatives } from '@stylistic/core'
import { el } from '../kit/dom/dom'
import { INQUIRY_COPY } from './inquiry.constants'
import { createAlternativeOption } from './inquiry.alternatives.helpers'
import type { BaseOption, AlternativeActions } from './inquiry.alternatives.types'
import { ALTERNATIVE_NOTE } from '../../domain/updateMessages/updateMessages.constants'

/** The alternatives section of one answer, placed between its text and its sources. */
export function createAlternatives(alternatives: InquiryAlternatives, card: Readonly<InquiryCard>, turnIndex: number, actions?: AlternativeActions): HTMLElement {
  const bases: BaseOption[] = []
  if (card.anchor) bases.push({ id: 'original', label: INQUIRY_COPY.originalLabel, text: card.anchor })
  const suggested = actions && actions.initialText !== undefined ? actions.initialText : card.suggestedText
  if (suggested) bases.push({ id: 'suggested', label: INQUIRY_COPY.alternativesSuggested, text: suggested })
  const section = el('section', 'alts inquiry-alts')
  section.appendChild(el('h3', 'inquiry-alts-title', alternatives.title))
  const list = el('ul', 'inquiry-alts-list')
  for (let index = 0; index < alternatives.options.length; index++) {
    const option = alternatives.options[index]
    if (!option) continue
    list.appendChild(createAlternativeOption(option, bases, turnIndex, index, actions))
  }
  section.appendChild(list)
  if (actions && actions.canUse) section.appendChild(el('p', 'small inquiry-alts-note', ALTERNATIVE_NOTE))
  return section
}
