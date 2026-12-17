// The settings view: profile, correction instructions, the two switches, review memory and the save bar.
import {
  ANALYSIS_PROFILE_LABEL,
  APPLY_FAILURE_REPORTING_COPY,
  CORRECTION_INSTRUCTIONS_COPY,
  REVIEW_MEMORY_COPY as MEMORY_COPY,
  SAVE_BUTTON_COPY,
  SETTINGS_BACK_LABEL,
  SETTINGS_LABEL,
  WORD_COMMENTS_COPY
} from '@stylistic/design'
import { el } from '../kit/dom/dom'
import { createButton } from '../kit/button/button'
import { createIcon } from '../kit/icon/icon'
import { createSelect } from '../kit/select/select'
import { createSpinner } from '../kit/spinner/spinner'
import { createTextArea } from '../kit/textarea/textarea'
import { PROFILES } from '@stylistic/core'
import { isSettingsDirty } from '../../domain/preferences/preferences'
import type { AnalysisProfileId } from '../../domain/hubWire/hubWire.types'
import type { SettingsProps } from './settings.types'
import { fieldWithLabel, switchField } from './settings.helpers'

/** The settings screen. */
export function renderSettings(props: SettingsProps): HTMLElement {
  const root = el('section', 'settings')
  const head = el('div', 'settings-head')
  head.appendChild(createButton({ ariaLabel: SETTINGS_BACK_LABEL, variant: 'subtle', iconOnly: true, icon: createIcon({ name: 'back', size: 20 }), onClick: props.onBack }))
  head.appendChild(el('h2', 'settings-title', SETTINGS_LABEL))
  root.appendChild(head)
  const body = el('div', 'settings-body')
  root.appendChild(body)

  const profile = fieldWithLabel(ANALYSIS_PROFILE_LABEL, 'profile-select', false)
  const select = createSelect({
    id: 'profile-select',
    ariaLabel: ANALYSIS_PROFILE_LABEL,
    choices: PROFILES.map(function (p) { return { value: p.id, label: p.label } }),
    value: props.draft.profile,
    onChange: function (value) {
      props.draft.profile = value as AnalysisProfileId
      refresh()
    }
  })
  profile.appendChild(select)
  body.appendChild(profile)

  const instructions = fieldWithLabel(CORRECTION_INSTRUCTIONS_COPY.title, 'instructions-box', true)
  const box = createTextArea({
    id: 'instructions-box',
    ariaLabel: CORRECTION_INSTRUCTIONS_COPY.title,
    placeholder: CORRECTION_INSTRUCTIONS_COPY.placeholder,
    rows: 5,
    maxLength: props.maxLength,
    value: props.draft.correctionInstructions || '',
    onInput: function (value) {
      props.draft.correctionInstructions = value
      refresh()
    }
  })
  const counter = el('div', 'counter')
  instructions.appendChild(el('p', 'field-hint', CORRECTION_INSTRUCTIONS_COPY.description))
  instructions.appendChild(box)
  instructions.appendChild(counter)
  body.appendChild(instructions)

  body.appendChild(
    switchField(
      APPLY_FAILURE_REPORTING_COPY.label,
      APPLY_FAILURE_REPORTING_COPY.description,
      props.draft.reportApplyFailures,
      function (on) {
        props.draft.reportApplyFailures = on
        refresh()
      }
    )
  )

  body.appendChild(
    switchField(WORD_COMMENTS_COPY.label, WORD_COMMENTS_COPY.hint, props.draft.insertWordComments, function (on) {
      props.draft.insertWordComments = on
      refresh()
    })
  )

  const memory = el('div', 'field')
  memory.appendChild(el('span', 'field-label field-title', MEMORY_COPY.title))
  memory.appendChild(el('p', 'field-hint', MEMORY_COPY.description))
  const step = props.memory.step
  if (step === 'confirming' || step === 'clearing') {
    const confirm = el('div', 'memory-confirm')
    confirm.setAttribute('role', 'alert')
    confirm.appendChild(el('p', 'memory-text', MEMORY_COPY.question))
    if (props.memory.hasPending) confirm.appendChild(el('p', 'memory-text', MEMORY_COPY.pending))
    confirm.appendChild(createButton({ label: step === 'clearing' ? MEMORY_COPY.clearing : MEMORY_COPY.confirm, variant: 'primary', disabled: step === 'clearing', onClick: props.onClearConfirm }))
    confirm.appendChild(createButton({ label: MEMORY_COPY.cancel, disabled: step === 'clearing', onClick: props.onClearCancel }))
    memory.appendChild(confirm)
  } else {
    const ask = createButton({ label: MEMORY_COPY.clear, disabled: !props.memory.hasReview, onClick: props.onClearAsk })
    ask.style.marginTop = '8px'
    memory.appendChild(ask)
    if (step === 'cleared') memory.appendChild(el('p', 'memory-done', MEMORY_COPY.success))
    if (step === 'failed') memory.appendChild(el('p', 'save-error', MEMORY_COPY.failure))
  }
  body.appendChild(memory)

  const bar = el('div', 'save-bar')
  const error = el('p', 'save-error')
  error.setAttribute('role', 'alert')
  const save = createButton({ label: props.saving ? SAVE_BUTTON_COPY.saving : SAVE_BUTTON_COPY.label, ariaLabel: SAVE_BUTTON_COPY.ariaLabel, variant: 'primary', onClick: props.onSave })
  if (props.saving) save.insertBefore(createSpinner({ size: 'small' }), save.firstChild)
  bar.appendChild(error)
  bar.appendChild(save)
  body.appendChild(bar)

  function refresh(): void {
    const used = (props.draft.correctionInstructions || '').length
    counter.textContent = used + ' / ' + props.maxLength
    save.disabled = props.saving || !isSettingsDirty(props.draft, props.saved)
    error.textContent = props.error
    error.style.display = props.error ? 'block' : 'none'
  }
  refresh()
  return root
}