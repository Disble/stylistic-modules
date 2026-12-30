import type { LedgerEntry } from '../domain/ledger/ledger.types'
import type { Item } from '../domain/item/item.types'
import type { FlowState, Ports } from './flow.types'

/** What the update and recovery functions need from the analysis flow. */
export interface UpdateHost {
  ports: Ports
  entries(): LedgerEntry[]
  setEntries(next: LedgerEntry[]): void
  find(id: string): Item | undefined
  state(): FlowState
  setState(next: FlowState): void
  publish(): void
  persist(): Promise<void>
}
