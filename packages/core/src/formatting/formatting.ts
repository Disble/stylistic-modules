/** How a track change's text asks to format its anchor instead of replacing it. */
export type MarkdownFormatting = 'bold' | 'italic'

/** Whether `text` begins with `prefix`. */
function startsWith(text: string, prefix: string): boolean {
  return text.slice(0, prefix.length) === prefix
}

/** Whether `text` ends with `suffix`. */
function endsWith(text: string, suffix: string): boolean {
  return text.length >= suffix.length && text.slice(text.length - suffix.length) === suffix
}

/**
 * The backend encodes typography as markdown in `suggestedText` (`**anchor**`, `*anchor*`), honoured only
 * when the inner text equals the anchor. Anything else is a literal replacement: null.
 */
export function markdownFormatting(suggestedText: string, anchor: string): MarkdownFormatting | null {
  if (startsWith(suggestedText, '**') && endsWith(suggestedText, '**') && suggestedText.length > 4) {
    return suggestedText.slice(2, -2) === anchor ? 'bold' : null
  }
  if (
    startsWith(suggestedText, '*') &&
    endsWith(suggestedText, '*') &&
    !startsWith(suggestedText, '**') &&
    !endsWith(suggestedText, '**') &&
    suggestedText.length > 2
  ) {
    return suggestedText.slice(1, -1) === anchor ? 'italic' : null
  }
  return null
}
