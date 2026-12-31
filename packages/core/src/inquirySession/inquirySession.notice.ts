import { inquiryDuration, inquiryStepLabel } from './inquirySession.helpers'
import type { InquiryAttempt, InquiryFailure, InquiryModelOption, InquiryStep } from './inquirySession.types'

/** Texts and labels shared by every panel for the continuity of an inquiry. */
export const INQUIRY_CONTINUITY_COPY = {
  stop: 'Detener respuesta',
  retry: 'Reintentar',
  retryWith: 'Reintentar con ',
  changeModel: 'Cambiar modelo',
  stoppedTitle: 'Detuviste la respuesta',
  connectionTitle: 'Se cortó la conexión',
  connectionHelp: 'Comprueba la red y que el Hub siga abierto.',
  quotaTitlePrefix: 'Cuota de ',
  quotaTitleSuffix: ' agotada',
  quotaTitle: 'Cuota agotada',
  quotaHelp: 'Elige un modelo de otro proveedor para esta consulta o cambia el predeterminado en el Hub.',
  otherTitle: 'No se pudo obtener la respuesta',
  noModelTitle: 'Selecciona un modelo para las consultas en Stylistic Hub.',
  incompleteMark: 'Respuesta incompleta',
  unfinished: 'Sin terminar',
  cutSuffix: ' · sin terminar',
  noAnswer: 'Sin respuesta',
  retryNoAnswer: 'Reintento sin respuesta',
  incompleteSentence: 'La respuesta quedó incompleta.',
  retryHint: 'Puedes reintentar.',
  retryWillUsePrefix: 'Reintentar usará ',
  webDeclinedActivity: 'No se buscó en la web',
  webDeclinedAnswer: 'De acuerdo. Me quedo con las fuentes de confianza.',
  webDeclinedAnnouncement: 'No se buscó en la web.',
  webSkippedLine: 'Seguiste sin buscar en la web.',
  modelDefaultGroup: 'Predeterminado del Workflow',
  modelTemporaryGroup: 'Solo en esta consulta',
  modelDefaultSuffix: ' (Workflow)',
  modelScope: 'Solo en esta consulta.',
  modelBack: 'Volver al del Workflow'
} as const

/** One action of a notice. */
export interface InquiryNoticeAction {
  id: 'retry' | 'change-model'
  label: string
  primary: boolean
}

/** The notice drawn under an interrupted attempt. */
export interface InquiryNotice {
  kind: 'stopped' | 'warning'
  title: string
  help?: string
  actions: InquiryNoticeAction[]
}

/** One option of the model selector, already written for its group. */
export interface InquiryModelChoice {
  id: string
  label: string
}

/** One optgroup of the model selector. */
export interface InquiryModelGroup {
  label: string
  options: InquiryModelChoice[]
}

/** The display name of one announced model, or its id when it is not in the list. */
function modelNameOf(models: readonly InquiryModelOption[], id: string | undefined): string {
  if (id === undefined) return ''
  for (let index = 0; index < models.length; index++) {
    const model = models[index]
    if (model && model.id === id) return model.name
  }
  return id
}

/** The provider prefix of a `provider/model` id. */
function providerPrefix(id: string): string {
  const slash = id.indexOf('/')
  return slash > 0 ? id.slice(0, slash) : id
}

/** Whether the selected model belongs to the provider of the failed one. */
function sameProviderOf(selected: string | undefined, failed: string | undefined): boolean {
  if (selected === undefined || failed === undefined || !selected || !failed) return false
  return providerPrefix(selected) === providerPrefix(failed)
}

/** Appends the sentence punctuation a compact title line needs. */
export function inquiryTitleLine(title: string): string {
  if (!title) return title
  const last = title.charAt(title.length - 1)
  if (last === '.' || last === '!' || last === '?') return title
  return title + '.'
}

/** Decides the notice of one failed or stopped attempt for the model selected now. */
export function inquiryNotice(
  failure: InquiryFailure,
  selectedModel: string | undefined,
  models: readonly InquiryModelOption[]
): InquiryNotice {
  const differs = selectedModel !== undefined && failure.model !== undefined && selectedModel !== failure.model
  const selectedName = modelNameOf(models, selectedModel)
  const retryLabel = differs ? INQUIRY_CONTINUITY_COPY.retryWith + selectedName : INQUIRY_CONTINUITY_COPY.retry
  if (failure.kind === 'stopped') {
    return {
      kind: 'stopped',
      title: INQUIRY_CONTINUITY_COPY.stoppedTitle,
      actions: [{ id: 'retry', label: retryLabel, primary: differs }]
    }
  }
  if (failure.kind === 'connection') {
    return {
      kind: 'warning',
      title: INQUIRY_CONTINUITY_COPY.connectionTitle,
      help: INQUIRY_CONTINUITY_COPY.connectionHelp,
      actions: [{ id: 'retry', label: retryLabel, primary: true }]
    }
  }
  if (failure.kind === 'quota') {
    const title = failure.provider
      ? INQUIRY_CONTINUITY_COPY.quotaTitlePrefix + failure.provider + INQUIRY_CONTINUITY_COPY.quotaTitleSuffix
      : INQUIRY_CONTINUITY_COPY.quotaTitle
    const canChange = !!(selectedModel && failure.model && sameProviderOf(selectedModel, failure.model))
    if (canChange) {
      return {
        kind: 'warning',
        title,
        help: INQUIRY_CONTINUITY_COPY.quotaHelp,
        actions: [
          { id: 'change-model', label: INQUIRY_CONTINUITY_COPY.changeModel, primary: !differs },
          { id: 'retry', label: retryLabel, primary: differs }
        ]
      }
    }
    return {
      kind: 'warning',
      title,
      actions: [{ id: 'retry', label: retryLabel, primary: differs }]
    }
  }
  return {
    kind: 'warning',
    title:
      failure.code === 'no_model'
        ? INQUIRY_CONTINUITY_COPY.noModelTitle
        : INQUIRY_CONTINUITY_COPY.otherTitle,
    actions: [{ id: 'retry', label: retryLabel, primary: differs }]
  }
}

/** Removes citation numbers and Markdown marks from the text written so far. */
export function inquiryPlainText(text: string): string {
  if (!text) return ''
  return text
    .replace(/\s*\[\d+\]/g, '')
    .replace(/<\/?(?:b|strong|i|em)>/gi, '')
    .replace(/\*/g, '')
}

/** The running label of a cut step, without its ellipsis and marked as unfinished. */
export function inquiryCutStepLabel(step: InquiryStep): string {
  const running: InquiryStep = { kind: step.kind, state: 'running', durationMs: step.durationMs }
  if (step.query !== undefined) running.query = step.query
  if (step.result !== undefined) running.result = step.result
  const label = inquiryStepLabel(running)
  const withoutEllipsis = label.charAt(label.length - 1) === '\u2026' ? label.slice(0, -1) : label
  return withoutEllipsis + INQUIRY_CONTINUITY_COPY.cutSuffix
}

/** The total time of an interrupted attempt: the sum of its steps' durations. */
function attemptDurationMs(steps: readonly InquiryStep[]): number {
  let total = 0
  for (let index = 0; index < steps.length; index++) {
    const step = steps[index]
    if (step && typeof step.durationMs === 'number' && isFinite(step.durationMs) && step.durationMs > 0) {
      total += step.durationMs
    }
  }
  return total
}

function joinSummary(parts: readonly string[]): string {
  let text = ''
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index]
    if (!part) continue
    text += (text ? ' · ' : '') + part
  }
  return text
}

/** The summary line of an interrupted attempt. */
export function inquiryAttemptSummary(attempt: InquiryAttempt): string {
  const model = attempt.modelName ? attempt.modelName : ''
  if (attempt.steps.length === 0) {
    const head =
      attempt.retried && attempt.keptEarlierPartial
        ? INQUIRY_CONTINUITY_COPY.retryNoAnswer
        : INQUIRY_CONTINUITY_COPY.noAnswer
    return joinSummary([head, model])
  }
  return joinSummary([
    INQUIRY_CONTINUITY_COPY.unfinished,
    model,
    inquiryDuration(attemptDurationMs(attempt.steps))
  ])
}

/** What the polite region says when an attempt is interrupted. */
export function inquiryInterruptedAnnouncement(attempt: InquiryAttempt, notice: InquiryNotice): string {
  const written = !!(attempt.partial && attempt.partial.replace(/\s/g, '').length > 0)
  const parts = [inquiryTitleLine(notice.title)]
  if (written) parts.push(INQUIRY_CONTINUITY_COPY.incompleteSentence)
  parts.push(INQUIRY_CONTINUITY_COPY.retryHint)
  return parts.join(' ')
}

/** What the polite region says when the model changes with a failed last attempt. */
export function inquiryRetryWillUseAnnouncement(
  selectedModel: string | undefined,
  models: readonly InquiryModelOption[]
): string {
  return INQUIRY_CONTINUITY_COPY.retryWillUsePrefix + modelNameOf(models, selectedModel) + '.'
}

/** The groups of the native model selector: the Workflow default and the temporary models. */
export function inquiryModelGroups(models: readonly InquiryModelOption[]): InquiryModelGroup[] {
  let defaultModel: InquiryModelOption | undefined
  const temporary: InquiryModelOption[] = []
  for (let index = 0; index < models.length; index++) {
    const model = models[index]
    if (!model) continue
    if (model.isDefault && !defaultModel) defaultModel = model
    else temporary.push(model)
  }
  const groups: InquiryModelGroup[] = []
  if (defaultModel) {
    groups.push({
      label: INQUIRY_CONTINUITY_COPY.modelDefaultGroup,
      options: [
        {
          id: defaultModel.id,
          label: defaultModel.name + INQUIRY_CONTINUITY_COPY.modelDefaultSuffix
        }
      ]
    })
  }
  if (temporary.length > 0) {
    const options: InquiryModelChoice[] = []
    for (let index = 0; index < temporary.length; index++) {
      const model = temporary[index]
      if (model) options.push({ id: model.id, label: model.name })
    }
    groups.push({ label: INQUIRY_CONTINUITY_COPY.modelTemporaryGroup, options })
  }
  return groups
}
