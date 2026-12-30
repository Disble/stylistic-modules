import type { UpdateCheckpoint } from './suggestionUpdate.types'

/** What to do with an update a previous session left half-done. */
export function decideRecovery(
  checkpoint: UpdateCheckpoint,
  found: { proposal?: string; original: 'intact' | 'changed' | 'unknown' }
): 'finish' | 'undo' | 'put-back' | 'conflict' {
  if (found.proposal === checkpoint.to) return 'finish'
  if (found.proposal === checkpoint.from) return 'undo'
  if (found.proposal === undefined) return found.original === 'intact' ? 'put-back' : 'conflict'
  return 'conflict'
}
