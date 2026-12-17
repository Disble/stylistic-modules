/** The six steps of the journey, in order. */
export const JOURNEY_NODES = [
  { id: 'text', label: 'Texto' },
  { id: 'checks', label: 'Revisión' },
  { id: 'instructions', label: 'Instrucciones' },
  { id: 'correction', label: 'Corrección' },
  { id: 'location', label: 'Ubicación' },
  { id: 'marking', label: 'Marcado' }
] as const

/** The three sections of a pass, in the order the hub works through them. */
export const SECTION_PILLS = [
  { section: 'reading', label: 'Leyendo' },
  { section: 'writing', label: 'Anotando' },
  { section: 'checking', label: 'Repasando' }
] as const

/** What a screen reader says before a step's name, by status. */
export const NODE_SR_PREFIX = {
  done: 'Completado: ',
  active: 'En curso: ',
  pending: 'Pendiente: ',
  skipped: 'Omitido: '
} as const

/** What a screen reader says before a section's name, by status. */
export const SECTION_SR_PREFIX = {
  done: 'Hecho: ',
  active: 'Ahora: ',
  pending: 'Después: '
} as const

/** Headline and detail while the hub has no part running. */
export const PREPARING_COPY = {
  headline: 'Preparando tu texto',
  detail: 'Abriendo el manuscrito en Stylistic Hub…'
} as const

/** Headline and detail of the quick checks. */
export const STATIC_CHECK_COPY = {
  headline: 'Revisión rápida',
  detail: 'Ortografía, frases gastadas y hábitos de estilo. Sin IA.'
} as const

/** Headline of the instructions pass, and what it says in each section. */
export const INSTRUCTIONS_COPY = {
  headline: 'Aplicando tus instrucciones',
  detail: {
    reading: 'Leyendo tus instrucciones con calma…',
    writing: 'Tomando nota de cómo quieres tu texto…',
    checking: 'Asegurándonos de no olvidar ninguna…'
  }
} as const

/** Headline of the correction pass, and what it says in the sections without a rotating line. */
export const CORRECTION_COPY = {
  headline: 'Corrigiendo tu estilo',
  detail: {
    writing: 'Anotando sugerencias al margen…',
    checking: 'Una última lectura antes de entregártelas…'
  }
} as const

/** Headline and detail of the step after the hub finished. */
export const LOCATING_COPY = {
  headline: 'Sugerencias validadas',
  detail: 'Ubicándolas en tu documento.'
} as const

/** What the waiting screen says about the work a cancel would lose, before and while Word marks. */
export const CANCEL_HINTS = {
  beforeMarking: {
    ask: null,
    confirm: 'Se pierde lo que ya llevamos corregido.'
  },
  marking: {
    ask: 'Si cancelas ahora, se conservan los cambios ya marcados.',
    confirm: 'Se conservan los cambios ya marcados.'
  }
} as const

/** The headline while Word marks the suggestions. */
export const MARKING_HEADLINE = 'Marcando cambios en Word'

/** The line shown while the correction pass reads, one per category in focus. */
export const FOCUS_LINES = {
  ortografia: 'Repasando la ortografía con lupa…',
  puntuacion: 'Revisando cada coma y cada raya…',
  lexico: 'Buscando la palabra justa…',
  gramatica: 'Comprobando que cada frase concuerde…',
  tipografia: 'Mirando comillas, rayas y espacios…',
  estilo: 'Afinando el ritmo de tus frases…'
} as const

/** The texts of the marking card and the tally under it. */
export const MARKING_COPY = {
  change: 'Cambio con control de cambios',
  comment: 'Comentario al margen',
  tallyEmpty: 'Llevando cada sugerencia a su lugar…',
  tallyPrefix: 'En tu documento: ',
  profile: 'Aprendiendo tu estilo'
} as const

/** The title of the waiting screen, over the headline of the step under way. */
export const WAITING_TITLE = 'Analizando tu texto'

/** The caption over the quoted correction instructions. */
export const INSTRUCTIONS_EXCERPT_TITLE = 'Tus instrucciones de corrección'

/** The labels of the cancel buttons of the waiting screen. */
export const CANCEL_COPY = {
  ask: 'Cancelar',
  keepWaiting: 'Seguir esperando',
  confirm: 'Sí, cancelar'
} as const
