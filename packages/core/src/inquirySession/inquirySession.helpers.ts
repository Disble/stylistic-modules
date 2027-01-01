import type { InquiryActivity, InquiryAnswerPart, InquiryDetailPair, InquiryModel, InquiryModelOption, InquirySentContext, InquirySource, InquiryStep, InquiryStepKind } from './inquirySession.types'

interface FormatToken {
  start: number
  end: number
  kind: 'star' | 'tag'
  style: 'strong' | 'em'
  tagName: string
  key: string
  canOpen: boolean
  canClose: boolean
  role: 'open' | 'close' | ''
}

const TAG_TOKENS: { raw: string; style: 'strong' | 'em'; tagName: string; isClose: boolean }[] = [
  { raw: '</strong>', style: 'strong', tagName: 'strong', isClose: true },
  { raw: '<strong>', style: 'strong', tagName: 'strong', isClose: false },
  { raw: '</em>', style: 'em', tagName: 'em', isClose: true },
  { raw: '<em>', style: 'em', tagName: 'em', isClose: false },
  { raw: '</b>', style: 'strong', tagName: 'b', isClose: true },
  { raw: '<b>', style: 'strong', tagName: 'b', isClose: false },
  { raw: '</i>', style: 'em', tagName: 'i', isClose: true },
  { raw: '<i>', style: 'em', tagName: 'i', isClose: false }
]

/** Whether a character is horizontal whitespace, used to leave a spaced star alone. */
function isSpaceChar(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f' || ch === '\v' || ch === '\u00a0'
}

/** The source with the given number, when the turn has one. */
function sourceByNumber(sources: readonly InquirySource[], number: number): InquirySource | undefined {
  for (let index = 0; index < sources.length; index++) {
    const candidate = sources[index]
    if (candidate && candidate.number === number) return candidate
  }
  return undefined
}

/** Adds text, merging it with the previous part when both are plain text with the same emphasis. */
function appendTextPart(parts: InquiryAnswerPart[], text: string, strong: boolean, emphasized: boolean): void {
  if (!text) return
  const last = parts.length > 0 ? parts[parts.length - 1] : undefined
  if (last && last.type === 'text' && last.strong === strong && last.emphasized === emphasized) {
    last.text += text
    return
  }
  parts.push({ type: 'text', text: text, strong: strong, emphasized: emphasized })
}

/** Splits one already-emphasised slice into text and citations that exist in the turn's sources. */
function appendTextWithCitations(
  parts: InquiryAnswerPart[],
  text: string,
  strong: boolean,
  emphasized: boolean,
  sources: readonly InquirySource[]
): void {
  if (!text) return
  const pattern = /\[(\d+)\]/g
  let start = 0
  let match = pattern.exec(text)
  while (match !== null) {
    const number = Number(match[1])
    const source = sourceByNumber(sources, number)
    if (source) {
      if (match.index > start) appendTextPart(parts, text.slice(start, match.index), strong, emphasized)
      parts.push({ type: 'citation', number: number, source: source, strong: strong, emphasized: emphasized })
      start = match.index + match[0].length
    }
    match = pattern.exec(text)
  }
  if (start < text.length) appendTextPart(parts, text.slice(start), strong, emphasized)
}

/** Finds the bare emphasis tags and star marks of one line. */
function tokenizeLine(line: string): FormatToken[] {
  const tokens: FormatToken[] = []
  let index = 0
  while (index < line.length) {
    const ch = line.charAt(index)
    if (ch === '<') {
      const probe = line.slice(index, index + 9).toLowerCase()
      let consumed = 0
      for (let tagIndex = 0; tagIndex < TAG_TOKENS.length; tagIndex++) {
        const tag = TAG_TOKENS[tagIndex]
        if (tag && probe.indexOf(tag.raw) === 0) {
          tokens.push({
            start: index,
            end: index + tag.raw.length,
            kind: 'tag',
            style: tag.style,
            tagName: tag.tagName,
            key: 'tag:' + tag.tagName,
            canOpen: !tag.isClose,
            canClose: tag.isClose,
            role: ''
          })
          consumed = tag.raw.length
          break
        }
      }
      if (consumed > 0) {
        index += consumed
        continue
      }
    } else if (ch === '*') {
      let runEnd = index + 1
      while (runEnd < line.length && line.charAt(runEnd) === '*') runEnd++
      const run = runEnd - index
      if (run === 1 || run === 2) {
        const before = index > 0 ? line.charAt(index - 1) : ''
        const after = runEnd < line.length ? line.charAt(runEnd) : ''
        const canOpen = after !== '' && !isSpaceChar(after)
        const canClose = before !== '' && !isSpaceChar(before)
        if (canOpen || canClose) {
          const style = run === 1 ? 'em' : 'strong'
          tokens.push({
            start: index,
            end: runEnd,
            kind: 'star',
            style: style,
            tagName: '',
            key: 'star:' + style,
            canOpen: canOpen,
            canClose: canClose,
            role: ''
          })
        }
      }
      index = runEnd
      continue
    }
    index++
  }
  return tokens
}

/** Marks the tokens that form non-empty pairs; everything else stays visible text. */
function matchTokens(tokens: FormatToken[], line: string): void {
  const nonSpace: number[] = [0]
  for (let index = 0; index < line.length; index++) {
    nonSpace.push((nonSpace[index] || 0) + (isSpaceChar(line.charAt(index)) ? 0 : 1))
  }
  const stack: FormatToken[] = []
  const opens: { [key: string]: FormatToken[] } = {}
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index] as FormatToken
    if (token.canClose) {
      const list = opens[token.key]
      const opener = list && list.length > 0 ? list[list.length - 1] : undefined
      if (opener && (nonSpace[token.start] || 0) - (nonSpace[opener.end] || 0) > 0) {
        while (stack.length > 0) {
          const top = stack.pop() as FormatToken
          const topList = opens[top.key]
          if (topList && topList.length > 0 && topList[topList.length - 1] === top) topList.pop()
          if (top === opener) break
        }
        opener.role = 'open'
        token.role = 'close'
        continue
      }
    }
    if (!token.canOpen) continue
    stack.push(token)
    const list = opens[token.key]
    if (list) list.push(token)
    else opens[token.key] = [token]
  }
}

/** Splits one line, since no mark crosses a line break. */
function processLine(line: string, sources: readonly InquirySource[], parts: InquiryAnswerPart[]): void {
  if (!line) return
  const tokens = tokenizeLine(line)
  if (tokens.length === 0) {
    appendTextWithCitations(parts, line, false, false, sources)
    return
  }
  matchTokens(tokens, line)
  let cursor = 0
  let strongCount = 0
  let emCount = 0
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index] as FormatToken
    if (!token.role) continue
    const strong = strongCount > 0
    const emphasized = emCount > 0
    appendTextWithCitations(parts, line.slice(cursor, token.start), strong, emphasized, sources)
    cursor = token.end
    if (token.role === 'open') {
      if (token.style === 'strong') strongCount++
      else emCount++
    } else if (token.style === 'strong') {
      strongCount--
    } else {
      emCount--
    }
  }
  appendTextWithCitations(parts, line.slice(cursor), strongCount > 0, emCount > 0, sources)
}

/**
 * Splits an answer into text and `[n]` citations, each part also saying whether it is strong or emphasized.
 * Only a number that exists in the turn's sources becomes a citation; any other bracket stays plain text.
 * Bold and italic accept `**x**`, `*x*` and the bare tags `<b>`, `<strong>`, `<i>`, `<em>` in any case.
 * An opening star must be followed by a non-space character and a closing one preceded by one, as in CommonMark.
 * Unpaired marks, empty pairs, tags with attributes and every other tag stay visible text; an unpaired mark does not
 * block a pair around it.
 * Runs in linear time on the input and needs no lookbehind, sticky flag or unicode flag for Internet Explorer 11.
 */
export function splitCitations(answer: string, sources: readonly InquirySource[]): InquiryAnswerPart[] {
  const parts: InquiryAnswerPart[] = []
  let position = 0
  while (position < answer.length) {
    const newline = answer.indexOf('\n', position)
    const lineEnd = newline === -1 ? answer.length : newline
    processLine(answer.slice(position, lineEnd), sources, parts)
    if (newline === -1) {
      position = lineEnd
    } else {
      appendTextPart(parts, '\n', false, false)
      position = newline + 1
    }
  }
  return parts
}

/** What each hub tool did: done, attempted, and where. Unknown tools of a newer hub use the last entry. */
const TOOLS: { [tool: string]: [string, string, string] } = {
  search_rae: ['Buscó', 'buscar', 'en la RAE'],
  read_rae_entry: ['Leyó', 'leer', 'en el Diccionario panhispánico de dudas'],
  search_web: ['Buscó', 'buscar', 'en la web'],
  other: ['Consultó', 'consultar', 'en otra fuente']
}

/** One line that tells the author what the investigator consulted, the same in every panel. */
export function inquiryActivityLabel(activity: InquiryActivity): string {
  const known = Object.prototype.hasOwnProperty.call(TOOLS, activity.tool)
  const words = TOOLS[known ? activity.tool : 'other'] as [string, string, string]
  const failed = activity.outcome === 'error'
  return (failed ? 'No se pudo completar: ' + words[1] : words[0]) + ' «' + activity.query + '» ' + words[2]
}


/** The phrase of each step kind for running, done and failed states. */
function stepPhrase(kind: InquiryStepKind, query: string, form: 'running' | 'done' | 'failed'): string {
  const suffix = form === 'running' ? '…' : ''
  const quoted = query ? ' «' + query + '»' : ''
  if (form === 'failed') {
    if (kind === 'read_card') return 'No se pudo completar: leer la corrección'
    if (kind === 'search_rae') return 'No se pudo completar: buscar' + quoted + ' en la RAE'
    if (kind === 'read_rae_entry') return 'No se pudo completar: leer' + quoted
    if (kind === 'search_web') return 'No se pudo completar: buscar' + quoted + ' en la web'
    return 'No se pudo completar: escribir la respuesta'
  }
  if (kind === 'read_card') return form === 'running' ? 'Leyendo la corrección…' : 'Leyó la corrección'
  if (kind === 'search_rae') return (form === 'running' ? 'Buscando' : 'Buscó') + quoted + ' en la RAE' + suffix
  if (kind === 'read_rae_entry') return (form === 'running' ? 'Leyendo' : 'Leyó') + quoted + suffix
  if (kind === 'search_web') return (form === 'running' ? 'Buscando' : 'Buscó') + quoted + ' en la web' + suffix
  return form === 'running' ? 'Escribiendo la respuesta…' : 'Escribió la respuesta'
}

/** One line that says what a step is doing or did, the same in every panel. */
export function inquiryStepLabel(step: InquiryStep): string {
  const query = step.query || ''
  if (step.state === 'error') return stepPhrase(step.kind, query, 'failed')
  return stepPhrase(step.kind, query, step.state === 'running' ? 'running' : 'done')
}

/** A duration in seconds with a comma and one decimal, as the panels show it. */
export function inquiryDuration(ms: number): string {
  const safe = typeof ms === 'number' && isFinite(ms) && ms > 0 ? ms : 0
  return (safe / 1000).toFixed(1).replace('.', ',') + ' s'
}

/** The summary of a turn: how many sources it consulted and the total time of its steps. */
export function inquiryStepsSummary(steps: readonly InquiryStep[], sources: readonly InquirySource[], elapsedMs?: number): string {
  let total = 0
  if (typeof elapsedMs === 'number' && isFinite(elapsedMs) && elapsedMs >= 0) {
    total = elapsedMs
  } else {
    for (let index = 0; index < steps.length; index++) {
      const step = steps[index]
      if (step && typeof step.durationMs === 'number' && isFinite(step.durationMs) && step.durationMs > 0) total += step.durationMs
    }
  }
  let lookedUpRae = false
  for (let index = 0; index < steps.length; index++) {
    const step = steps[index]
    if (step && step.state === 'ok' && (step.kind === 'search_rae' || step.kind === 'read_rae_entry')) {
      lookedUpRae = true
      break
    }
  }
  const count = sources ? sources.length : 0
  const head = count === 0
    ? (lookedUpRae ? 'Consultó la RAE · Sin citas' : 'Respondió sin fuentes')
    : 'Consultó ' + count + (count === 1 ? ' fuente' : ' fuentes')
  return head + ' · ' + inquiryDuration(total)
}

/** Uppercases the first letter of a sentence without touching the rest. */
function uppercaseFirst(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text
}

/** Names the parts of the card that were really sent, leaving out anything absent. */
function cardDataSummary(context: InquirySentContext): string {
  const parts: string[] = []
  const card = context.card
  if (card) {
    if (card.original !== undefined || card.anchor !== undefined) parts.push('original')
    if (card.suggestedText !== undefined) parts.push('propuesta')
    if (card.justification !== undefined) parts.push('motivo')
  }
  const surrounding = context.surrounding
  if (surrounding && (surrounding.before || surrounding.after)) parts.push('texto cercano')
  if (parts.length === 0) return ''
  const last = parts.length > 1 ? parts[parts.length - 1] : ''
  const body = parts.length > 1
    ? parts.slice(0, parts.length - 1).join(', ') + ' y ' + last
    : parts[0] as string
  return uppercaseFirst(body) + ' de esta tarjeta.'
}

/** The label and value pairs of one step's detail box; nothing missing is invented. */
export function inquiryStepDetail(step: InquiryStep, sent?: InquirySentContext): InquiryDetailPair[] {
  if (step.kind === 'read_card') {
    const value = sent ? cardDataSummary(sent) : ''
    return value ? [{ label: 'Datos usados', value: value }] : []
  }
  if (step.kind === 'search_rae' || step.kind === 'read_rae_entry' || step.kind === 'search_web') {
    const pairs: InquiryDetailPair[] = []
    if (step.query !== undefined) pairs.push({ label: 'Búsqueda', value: step.query })
    if (step.result !== undefined) pairs.push({ label: 'Resultado', value: step.result })
    return pairs
  }
  return []
}

/** Turns the activity of an older reply into steps, so stored turns keep giving lines and a summary. */
export function inquiryStepsFromActivity(activity: readonly InquiryActivity[]): InquiryStep[] {
  const steps: InquiryStep[] = []
  for (let index = 0; index < activity.length; index++) {
    const entry = activity[index]
    if (!entry) continue
    const kind: InquiryStepKind | undefined =
      entry.tool === 'search_rae' ? 'search_rae'
      : entry.tool === 'read_rae_entry' ? 'read_rae_entry'
      : entry.tool === 'search_web' ? 'search_web'
      : undefined
    if (!kind) continue
    steps.push({
      kind: kind,
      state: entry.outcome === 'error' ? 'error' : 'ok',
      durationMs: entry.durationMs,
      query: entry.query
    })
  }
  return steps
}


/** The offered models, the usual one first and marked, and the usual model's id. */
interface InquiryModelSetup {
  defaultModel?: string
  options: InquiryModelOption[]
}

/** Orders the offered models and keeps the provider display names the hub announced. */
export function inquiryModelOptions(
  models: readonly InquiryModel[] | undefined,
  defaultModel: string | null | undefined
): InquiryModelSetup {
  const offered = models ? models.slice() : []
  const wanted = defaultModel ?? undefined
  let foundDefault: InquiryModel | undefined
  for (let index = 0; index < offered.length; index++) {
    const model = offered[index]
    if (model && model.id === wanted) foundDefault = model
  }
  const ordered: InquiryModel[] = []
  if (foundDefault) ordered.push(foundDefault)
  for (let index = 0; index < offered.length; index++) {
    const model = offered[index]
    if (model && model !== foundDefault) ordered.push(model)
  }
  const options: InquiryModelOption[] = []
  for (let index = 0; index < ordered.length; index++) {
    const model = ordered[index]
    if (!model) continue
    const option: InquiryModelOption = {
      id: model.id,
      name: model.name,
      isDefault: foundDefault ? model.id === foundDefault.id : false
    }
    if (model.provider !== undefined) option.provider = model.provider
    options.push(option)
  }
  const setup: InquiryModelSetup = { options }
  if (foundDefault) setup.defaultModel = foundDefault.id
  return setup
}
