import type { NoteParagraphs } from './noteText.types'

/** Every non-blank line of the note is one paragraph; a note has no Word indents. */
export function readNote(text: string): NoteParagraphs {
  const source: NoteParagraphs['source'] = []
  const starts: number[] = []
  let offset = 0
  for (const raw of text.split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw
    if (line.trim().length > 0) {
      source.push({ text: line, indented: false })
      starts.push(offset)
    }
    offset += raw.length + 1
  }
  return { source, starts }
}
