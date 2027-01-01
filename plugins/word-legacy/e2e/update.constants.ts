/** The author and date the page uses for every mark. */
export const META = { author: 'Stylistic', date: '2026-12-16T12:00:00Z' }

/** Another author's mark used outside the edited suggestion. */
export const OTHER_META = { author: 'Otra Autora', date: '2026-12-16T12:05:00Z' }

/** Office setting that tells the reopened page to resume the save case. */
export const PHASE_KEY = 'stylistic.update-e2e.phase'

/** Phase value stored before the save, close and reopen step. */
export const SAVE_READY = 'save-ready'

/** Tags of the marks driven by the page's named pauses. */
export const TAGS = {
  undo: 'stylistic:track-change:undo-e2e',
  save: 'stylistic:track-change:save-e2e',
  own: 'stylistic:track-change:foreign-own-e2e',
  foreign: 'otra:track-change:foreign-e2e'
}

/** The synthetic paragraphs seeded in the test document, each identified by its Case marker. */
export const LINES = [
  'Case a: alpha original omega.',
  'Case b: bravo original delta.',
  'Case d: one two three.',
  'Case f: own mark and outside word.',
  'Case undo: undo original tail.',
  'Case save: save original tail.'
]
