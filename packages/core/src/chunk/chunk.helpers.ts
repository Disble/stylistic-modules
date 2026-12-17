/** How many line breaks, spaces and tabs run from `offset`: the separator that follows a chunk in the original text. */
export function separatorLengthAt(text: string, offset: number): number {
  let length = 0
  let i = offset
  while (i < text.length) {
    const char = text.charAt(i)
    if (char === '\r' || char === '\n' || char === ' ' || char === '\t') {
      length++
      i++
    } else {
      break
    }
  }
  return length
}
