// Entry of the update e2e page: runs the update cases in real Word 2016.
import { startUpdateCheck } from './update.helpers'

/** Runs the update page check once the script loads. */
export function runUpdateE2e(): void {
  startUpdateCheck()
}

runUpdateE2e()
