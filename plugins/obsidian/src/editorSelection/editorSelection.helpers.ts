/** Whether an editor update changes what the pane shows about the selection: the selection or the text moved while something is, or was, selected. */
export function selectionMoved(touched: boolean, was: boolean, now: boolean): boolean {
  return touched && (was || now)
}
