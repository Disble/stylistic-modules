/** The label of the settings screen: its title, and the name of the button that opens it. */
export const SETTINGS_LABEL = 'Settings'

/** The accessible name of the button that leaves the settings screen. */
export const SETTINGS_BACK_LABEL = 'Volver'

/** The label of the analysis profile field. */
export const ANALYSIS_PROFILE_LABEL = 'Perfil de análisis'

/** The correction instructions field: its title, the hint under it and the placeholder of the empty box. */
export const CORRECTION_INSTRUCTIONS_COPY = {
  title: 'Instrucciones globales de corrección',
  description:
    'Reglas que quieres que el corrector vigile en todos tus documentos. ' +
    'Por ejemplo: subordinadas demasiado largas, muletillas o adverbios en -mente.',
  placeholder: 'Vigila subordinadas demasiado largas, muletillas y adverbios -mente cuando no aporten precisión.'
} as const

/** The switch that sends apply failures to the hub: its label and what it sends, keeps and where it can go. */
export const APPLY_FAILURE_REPORTING_COPY = {
  label: 'Enviar al hub las sugerencias que no se pudieron aplicar',
  description:
    'Cuando Word no puede aplicar una sugerencia, Stylistic envía al hub de este equipo ' +
    'la sugerencia y fragmentos de tu documento cercanos a donde falló, y el hub los ' +
    'guarda en su registro para poder corregir el fallo. El registro se queda en este ' +
    'equipo y solo sale de él si lo exportas desde el hub.'
} as const

/** The switch that inserts comments in Word: its label and what turning it off does. */
export const WORD_COMMENTS_COPY = {
  label: 'Insertar comentarios en Word',
  hint: 'Si lo desactivas, las sugerencias no añaden comentarios en Word.'
} as const

/** The save button: its label, its label while saving and its accessible name. */
export const SAVE_BUTTON_COPY = {
  label: 'Guardar',
  saving: 'Guardando...',
  ariaLabel: 'Guardar configuración'
} as const

/** The review memory section. */
export const REVIEW_MEMORY_COPY = {
  title: 'Memoria de revisión',
  description: 'Este documento guarda las sugerencias de tus análisis para que puedas retomar la revisión donde la dejaste.',
  clear: 'Borrar la memoria de revisión',
  question: '¿Borrar la memoria de revisión de este documento?',
  pending:
    'Quedan sugerencias pendientes: sus tarjetas no volverán al abrir el panel. ' +
    'Sus cambios seguirán en Word y podrás resolverlos desde Revisar.',
  confirm: 'Borrar',
  clearing: 'Borrando...',
  cancel: 'Cancelar',
  success: 'Memoria borrada.',
  failure: 'No se pudo borrar la memoria. Inténtalo de nuevo.'
} as const
