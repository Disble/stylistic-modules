import type { Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { selectionMoved } from './editorSelection.helpers'

/** An editor extension that calls `onChange` when the author selects text, changes the selection or clears it, not on every caret move. */
export function selectionWatcher(onChange: () => void): Extension {
  let selected = false
  return EditorView.updateListener.of((update) => {
    const now = !update.state.selection.main.empty
    const moved = selectionMoved(update.selectionSet || update.docChanged, selected, now)
    selected = now
    if (moved) onChange()
  })
}
