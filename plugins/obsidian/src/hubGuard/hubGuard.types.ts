import type { Hub } from '@stylistic/hub-client'

/** The way to a hub that has proven its identity. */
export interface HubAccess {
  /** A hub client for `token`. Every request it sends passes the identity check first. */
  hubFor(token: string): Hub
}
