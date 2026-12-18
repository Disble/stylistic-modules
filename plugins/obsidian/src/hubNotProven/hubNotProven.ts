import type { HubError } from '@stylistic/hub-client'
import { PROOF_FAILED_DETAIL, PROOF_FAILED_STATUS } from './hubNotProven.constants'

/** The hub could not prove who it is: nothing was sent to it. */
export class HubNotProven extends Error implements HubError {
  readonly status = PROOF_FAILED_STATUS
  constructor() {
    super(PROOF_FAILED_DETAIL)
  }
}
