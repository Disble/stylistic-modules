import { NOTHING_APPLIED_MESSAGE, SELECTION_SCOPE_PREFIX, SELECTION_STATUS_SUFFIX, STRIP_PROFILE_DONE, STRIP_PROFILE_PENDING, STRIP_REVIEW_NOTE } from './results.constants'

/** Returns the singular or the plural form for a count. */
function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural
}

/** The sentence under the chips: how much review work remains. */
export function buildReviewProgressSummary(isSelection: boolean, applied: number, resolved: number, remaining: number): string {
  const scopePrefix = isSelection ? SELECTION_SCOPE_PREFIX : ''
  if (applied === 0) return scopePrefix + 'No hay sugerencias aplicadas para revisar.'
  if (remaining === 0) {
    const done = scopePrefix + 'Ya no te quedan sugerencias aplicadas por revisar.'
    return resolved === 0 ? done : done + ' ' + resolved + ' ' + pluralize(resolved, 'ya resuelta.', 'ya resueltas.')
  }
  const resolvedText = resolved === 0 ? 'Todavía no resolviste ninguna.' : resolved + ' ' + pluralize(resolved, 'ya resuelta.', 'ya resueltas.')
  return (
    scopePrefix +
    'Te faltan ' +
    remaining +
    ' de ' +
    applied +
    ' ' +
    pluralize(applied, 'sugerencia aplicada', 'sugerencias aplicadas') +
    ' por revisar. ' +
    resolvedText
  )
}

/** How many suggestions did not go through, by cause. `needsAttention` is for hosts that count it. */
export interface ReviewProgressProblems {
  notFound: number
  failedOther: number
  needsAttention?: number
  chunkErrors: number
}

/** The sentences that follow the summary, one per cause that has a count; empty when none has. */
export function buildReviewProgressProblems(problems: ReviewProgressProblems): string {
  let text = ''
  if (problems.notFound > 0) text += ' ' + problems.notFound + ' no encontrada(s) en el texto.'
  if (problems.failedOther > 0) text += ' ' + problems.failedOther + ' no pudo/pudieron aplicarse.'
  if (problems.needsAttention !== undefined && problems.needsAttention > 0) text += ' ' + problems.needsAttention + ' requiere(n) revisión manual.'
  if (problems.chunkErrors > 0) text += ' ' + problems.chunkErrors + ' fragmento(s) con error.'
  return text
}

/** The two lines of the green strip: how many changes were marked and how the style profile stands. */
export function buildResultsStripCopy(markedCount: number, profile: string | undefined): { title: string; note: string } {
  const profileNote =
    profile === 'pending'
      ? STRIP_PROFILE_PENDING
      : profile === 'updated' || profile === 'unchanged'
        ? STRIP_PROFILE_DONE
        : ''
  const review = STRIP_REVIEW_NOTE
  return {
    title: markedCount + ' ' + pluralize(markedCount, 'cambio marcado', 'cambios marcados') + ' en tu documento',
    note: profileNote ? review + ' ' + profileNote : review
  }
}

/** How many suggestions an analysis marked, did not find and could not apply. */
export interface ApplyOutcomeCounts {
  success: number
  notFound: number
  failedOther: number
}

/** The status bar's message for an analysis that has just been marked. */
export function buildApplyStatusMessage(counts: ApplyOutcomeCounts, isSelection: boolean): string {
  const suffix = isSelection ? SELECTION_STATUS_SUFFIX : ''
  if (counts.success > 0 && counts.notFound + counts.failedOther === 0) return counts.success + ' sugerencia(s) insertada(s) como Track Changes' + suffix + '.'
  if (counts.success > 0) {
    const parts = [counts.success + ' aplicada(s)']
    if (counts.notFound > 0) parts.push(counts.notFound + ' no encontrada(s)')
    if (counts.failedOther > 0) parts.push(counts.failedOther + ' fallida(s)')
    return parts.join(', ') + suffix + '.'
  }
  return NOTHING_APPLIED_MESSAGE
}

/** The toast text after cards were discarded. */
export function buildDiscardToastMessage(count: number): string {
  return count === 1 ? '1 sugerencia descartada' : count + ' sugerencias descartadas'
}
