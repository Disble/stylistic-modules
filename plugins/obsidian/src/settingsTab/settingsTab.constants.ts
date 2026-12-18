import { APPLY_FAILURE_REPORTING_COPY } from '@stylistic/design'

/**
 * The switch that sends the suggestions Stylistic could not place to the hub. It keeps the Word add-in's label and says
 * the same about what is sent, kept and where it can go; only the place the suggestion failed in is the note.
 */
export const REPORT_FAILURES_COPY = {
  label: APPLY_FAILURE_REPORTING_COPY.label,
  description:
    'Cuando Stylistic no puede ubicar una sugerencia en tu nota, envía al hub de este equipo ' +
    'la sugerencia y fragmentos de tu nota cercanos a donde falló, y el hub los ' +
    'guarda en su registro para poder corregir el fallo. El registro se queda en este ' +
    'equipo y solo sale de él si lo exportas desde el hub.'
} as const
