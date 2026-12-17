import type { ApplyFailureHost } from '@stylistic/core'
import type { Hub } from '@stylistic/hub-client'

/** What the reporter needs from outside: the hub, the author's choice and the host the reports name. */
export interface FailureReporterDeps {
  /** The hub client, or undefined while there is no token. */
  hub: () => Hub | undefined
  /** Whether the author allows reporting; read for every report so a change applies at once. */
  enabled: () => Promise<boolean>
  host: ApplyFailureHost
}
