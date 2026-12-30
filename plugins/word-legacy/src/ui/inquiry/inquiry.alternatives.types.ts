/** Which text of the card an option is compared with. */
export type BaseId = 'original' | 'suggested'

/** One available comparison base of an option. */
export interface BaseOption {
  id: BaseId
  label: string
  text: string
}
