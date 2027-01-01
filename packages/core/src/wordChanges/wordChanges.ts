import type { WordChangeRun, WordChangeSegment } from './wordChanges.types'

/** Letters with accents and digits form words; every other non-space character is a single sign. */
const WORD_CHAR = /[0-9A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02AF\u1E00-\u1EFF]/
const SPACE_CHAR = /\s/

interface Token {
  key: string
  raw: string
  word: boolean
}

interface Operation {
  kind: 'equal' | 'removed' | 'added'
  base: Token | undefined
  option: Token | undefined
}

interface EqualPair {
  base: string
  option: string
  word: boolean
}

interface EqualBlock {
  kind: 'equal'
  pairs: EqualPair[]
  words: number
}

interface ChangeBlock {
  kind: 'change'
  removed: string
  added: string
}

type Block = EqualBlock | ChangeBlock

function isHighSurrogate(ch: string): boolean {
  const code = ch.charCodeAt(0)
  return code >= 0xd800 && code <= 0xdbff
}

function isLowSurrogate(ch: string): boolean {
  const code = ch.charCodeAt(0)
  return code >= 0xdc00 && code <= 0xdfff
}

/** Splits text into tokens, each carrying the whitespace before it. */
function tokenize(text: string): Token[] {
  const tokens: Token[] = []
  let index = 0
  while (index < text.length) {
    const start = index
    while (index < text.length && SPACE_CHAR.test(text.charAt(index))) index += 1
    if (index >= text.length) {
      const trailing = text.slice(start)
      if (tokens.length > 0) {
        const last = tokens[tokens.length - 1] as Token
        last.raw += trailing
      } else {
        tokens.push({ key: trailing, raw: trailing, word: false })
      }
      break
    }
    const contentStart = index
    const first = text.charAt(index)
    let word = false
    if (WORD_CHAR.test(first)) {
      word = true
      while (index < text.length && WORD_CHAR.test(text.charAt(index))) index += 1
    } else if (isHighSurrogate(first) && index + 1 < text.length && isLowSurrogate(text.charAt(index + 1))) {
      index += 2
    } else {
      index += 1
    }
    tokens.push({
      key: text.slice(contentStart, index),
      raw: text.slice(start, index),
      word: word
    })
  }
  return tokens
}

/** The longest common sequence decides which tokens stay in order. */
function compareTokens(base: Token[], option: Token[]): Operation[] {
  const rows = base.length
  const columns = option.length
  const lengths: number[][] = []
  for (let row = 0; row <= rows; row += 1) {
    const line: number[] = []
    for (let column = 0; column <= columns; column += 1) line.push(0)
    lengths.push(line)
  }
  for (let row = rows - 1; row >= 0; row -= 1) {
    const current = lengths[row] as number[]
    const below = lengths[row + 1] as number[]
    const token = base[row] as Token
    for (let column = columns - 1; column >= 0; column -= 1) {
      const candidate = option[column] as Token
      if (token.key === candidate.key) {
        current[column] = (below[column + 1] as number) + 1
      } else {
        const down = below[column] as number
        const right = current[column + 1] as number
        current[column] = down >= right ? down : right
      }
    }
  }
  const operations: Operation[] = []
  let row = 0
  let column = 0
  while (row < rows && column < columns) {
    const token = base[row] as Token
    const candidate = option[column] as Token
    if (token.key === candidate.key) {
      operations.push({ kind: 'equal', base: token, option: candidate })
      row += 1
      column += 1
    } else if ((lengths[row + 1]?.[column] as number) >= (lengths[row]?.[column + 1] as number)) {
      operations.push({ kind: 'removed', base: token, option: undefined })
      row += 1
    } else {
      operations.push({ kind: 'added', base: undefined, option: candidate })
      column += 1
    }
  }
  while (row < rows) {
    operations.push({ kind: 'removed', base: base[row] as Token, option: undefined })
    row += 1
  }
  while (column < columns) {
    operations.push({ kind: 'added', base: undefined, option: option[column] as Token })
    column += 1
  }
  return operations
}

function blocksOf(operations: Operation[]): Block[] {
  const blocks: Block[] = []
  for (let index = 0; index < operations.length; index += 1) {
    const operation = operations[index] as Operation
    const last = blocks.length > 0 ? (blocks[blocks.length - 1] as Block) : undefined
    if (operation.kind === 'equal') {
      const base = operation.base as Token
      const option = operation.option as Token
      if (last && last.kind === 'equal') {
        last.pairs.push({ base: base.raw, option: option.raw, word: base.word })
        if (base.word) last.words += 1
      } else {
        blocks.push({
          kind: 'equal',
          pairs: [{ base: base.raw, option: option.raw, word: base.word }],
          words: base.word ? 1 : 0
        })
      }
      continue
    }
    if (!last || last.kind !== 'change') blocks.push({ kind: 'change', removed: '', added: '' })
    const change = blocks[blocks.length - 1] as ChangeBlock
    if (operation.kind === 'removed') change.removed += (operation.base as Token).raw
    else change.added += (operation.option as Token).raw
  }
  return blocks
}

function equalBaseText(block: EqualBlock): string {
  let text = ''
  for (let index = 0; index < block.pairs.length; index += 1) text += (block.pairs[index] as EqualPair).base
  return text
}

function equalOptionText(block: EqualBlock): string {
  let text = ''
  for (let index = 0; index < block.pairs.length; index += 1) text += (block.pairs[index] as EqualPair).option
  return text
}

function equalRunText(block: EqualBlock, afterChange: boolean): string {
  let text = ''
  for (let index = 0; index < block.pairs.length; index += 1) {
    const pair = block.pairs[index] as EqualPair
    if (index === 0 && afterChange && !SPACE_CHAR.test(pair.option.charAt(0)) && SPACE_CHAR.test(pair.base.charAt(0))) {
      text += ' '
    }
    text += pair.option
  }
  return text
}

/** Joins the two changes when fewer than two words of unchanged text separate them. */
function joinCloseChanges(blocks: Block[]): Block[] {
  const joined: Block[] = []
  let index = 0
  while (index < blocks.length) {
    const block = blocks[index] as Block
    const previous = joined.length > 0 ? (joined[joined.length - 1] as Block) : undefined
    if (block.kind === 'equal') {
      const next = index + 1 < blocks.length ? (blocks[index + 1] as Block) : undefined
      if (previous && previous.kind === 'change' && next && next.kind === 'change' && block.words < 2) {
        previous.removed += equalBaseText(block) + next.removed
        previous.added += equalOptionText(block) + next.added
        index += 2
        continue
      }
      joined.push(block)
      index += 1
      continue
    }
    if (previous && previous.kind === 'change') {
      previous.removed += block.removed
      previous.added += block.added
    } else {
      joined.push({ kind: 'change', removed: block.removed, added: block.added })
    }
    index += 1
  }
  return joined
}

/** Compares the base text with an option as runs that keep or change whole words. */
export function wordChanges(base: string, option: string): WordChangeRun[] {
  const blocks = joinCloseChanges(blocksOf(compareTokens(tokenize(base), tokenize(option))))
  const runs: WordChangeRun[] = []
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index] as Block
    if (block.kind === 'equal') {
      const previous = index > 0 ? (blocks[index - 1] as Block) : undefined
      runs.push({ equal: equalRunText(block, !!previous && previous.kind === 'change'), removed: '', added: '' })
    } else {
      runs.push({ equal: '', removed: block.removed, added: block.added })
    }
  }
  return runs
}

interface TextEdges {
  lead: string
  core: string
  trail: string
}

function splitEdges(text: string): TextEdges {
  let start = 0
  while (start < text.length && SPACE_CHAR.test(text.charAt(start))) start += 1
  if (start === text.length) return { lead: text, core: '', trail: '' }
  let end = text.length
  while (end > start && SPACE_CHAR.test(text.charAt(end - 1))) end -= 1
  return { lead: text.slice(0, start), core: text.slice(start, end), trail: text.slice(end) }
}

function pushSegment(segments: WordChangeSegment[], kind: WordChangeSegment['kind'], text: string): void {
  if (!text) return
  const last = segments.length > 0 ? segments[segments.length - 1] : undefined
  if (kind === 'equal' && last && last.kind === 'equal') {
    last.text += text
    return
  }
  segments.push({ kind: kind, text: text })
}

/** Turns the runs of a word comparison into drawable segments, keeping spaces outside changes. */
export function wordChangeSegments(base: string, option: string): WordChangeSegment[] {
  const runs = wordChanges(base, option)
  const segments: WordChangeSegment[] = []
  for (let index = 0; index < runs.length; index += 1) {
    const run = runs[index] as WordChangeRun
    if (run.equal) {
      pushSegment(segments, 'equal', run.equal)
      continue
    }
    const removed = splitEdges(run.removed)
    const added = splitEdges(run.added)
    if (!removed.core && !added.core) {
      pushSegment(segments, 'equal', added.lead || added.trail || removed.lead || removed.trail)
      continue
    }
    pushSegment(segments, 'equal', added.lead || removed.lead)
    if (removed.core) pushSegment(segments, 'removed', removed.core)
    if (added.core) {
      if (removed.core && WORD_CHAR.test(added.core.charAt(0))) pushSegment(segments, 'equal', ' ')
      pushSegment(segments, 'added', added.core)
    }
    pushSegment(segments, 'equal', added.trail || removed.trail)
  }
  return segments
}
