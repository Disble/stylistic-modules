/** What a filter chip is made of. */
export interface ChipOptions {
  label: string
  /** Shown after the label in the open panel's chips. */
  count?: number
  ariaLabel?: string
  /** The chip is the one selected; screen readers hear it as pressed. */
  active: boolean
  /** Adds the dismiss icon; a removable chip is an action, so it has no aria-pressed. */
  removable?: boolean
  onClick: () => void
}

/** The non-removable «Todas» chip shown when no filter is chosen. */
export interface DefaultChipOptions {
  label: string
  ariaLabel: string
}
