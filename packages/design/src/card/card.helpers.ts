/** The accessible name of a severity indicator, from the word shown for the severity. */
export function buildSeverityAriaLabel(severityLabel: string): string {
  return 'Severidad ' + severityLabel
}

/** The bold line of a failed card: not found, or could not be applied. */
export function buildFailureHeadline(isNotFound: boolean, anchor: string): string {
  return (isNotFound ? 'No encontrado: "' : 'No se pudo aplicar: "') + anchor + '"'
}
