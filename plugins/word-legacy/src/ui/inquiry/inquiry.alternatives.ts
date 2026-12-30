import type { InquiryCard, InquiryAlternatives } from '@stylistic/core'
import { el } from '../kit/dom/dom'
import { INQUIRY_COPY } from './inquiry.constants'
import { createAlternativeOption } from './inquiry.alternatives.helpers'
import type { BaseOption } from './inquiry.alternatives.types'

/** The alternatives section of one answer, placed between its text and its sources. */
export function createAlternatives(alternatives: InquiryAlternatives, card: Readonly<InquiryCard>, turnIndex: number): HTMLElement {
  const bases: BaseOption[] = []
  if (card.anchor) bases.push({ id: 'original', label: INQUIRY_COPY.originalLabel, text: card.anchor })
  if (card.suggestedText) bases.push({ id: 'suggested', label: INQUIRY_COPY.alternativesSuggested, text: card.suggestedText })
  const section = el('section', 'alts inquiry-alts')
  section.appendChild(el('h3', 'inquiry-alts-title', alternatives.title))
  const list = el('ul', 'inquiry-alts-list')
  for (let index = 0; index < alternatives.options.length; index++) {
    const option = alternatives.options[index]
    if (!option) continue
    list.appendChild(createAlternativeOption(option, bases, turnIndex, index))
  }
  section.appendChild(list)
  return section
}
