/** Which text of the card an option is compared with. */
export type BaseId = 'original' | 'suggested'

/** One available comparison base of an option. */
export interface BaseOption {
  id: BaseId
  label: string
  text: string
}

/** What an option can do with the card's proposal field. */
export interface AlternativeActions {
  initialText?: string
  canUse?: boolean
  onUse?: (text: string) => void
}
