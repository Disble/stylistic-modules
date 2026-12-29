import { REQUEST_COUNTER, VERSION_PATTERN } from './hub.constants'
import type { HubError, HttpRequest, HttpResponse, InquiryActivity, InquiryReply, InquirySource } from './hub.types'

/** Whether `version` is `minimum` or later; a pre-release comes before its release, an unreadable one never qualifies. */
export function isVersionAtLeast(version: string | undefined, minimum: string): boolean {
  const actual = VERSION_PATTERN.exec((version || '').replace(/^\s+|\s+$/g, ''))
  const required = VERSION_PATTERN.exec(minimum)
  if (!actual || !required) return false
  for (let part = 1; part <= 3; part++) {
    const difference = Number(actual[part]) - Number(required[part])
    if (difference !== 0) return difference > 0
  }
  return actual[4] === undefined || required[4] !== undefined
}

/** An error that carries the HTTP status. */
export function hubError(message: string, status?: number, code?: string): HubError {
  const error: HubError = new Error(message)
  if (status !== undefined) error.status = status
  if (code) error.code = code
  return error
}

/** The problem code a refusal carries, or nothing when the body has none. */
export function problemCode(response: HttpResponse): string | undefined {
  try {
    const code = JSON.parse(response.body).code
    return typeof code === 'string' && code ? code : undefined
  } catch {
    return undefined
  }
}

/** The hub answers refusals as problem+json; `detail` carries the cause. */
export function problemDetail(response: HttpResponse): string {
  try {
    const parsed = JSON.parse(response.body)
    const text = parsed && (parsed.detail || parsed.title)
    if (typeof text === 'string' && text.replace(/\s/g, '').length > 0) return text.replace(/^\s+|\s+$/g, '')
  } catch {
    // not JSON: fall through to the status line
  }
  return 'HTTP ' + response.status
}

/** Whether a value from the hub is an object with named fields. */
function isRecord(value: unknown): value is { [key: string]: unknown } {
  return typeof value === 'object' && value !== null
}

/** One source as the hub sent it, or nothing when its shape is not the contract's. */
function cleanSource(value: unknown): InquirySource | undefined {
  if (!isRecord(value)) return undefined
  const number = value.number
  const title = value.title
  const url = value.url
  const kind = value.kind
  const consultedAt = value.consultedAt
  if (typeof number !== 'number' || !isFinite(number) || number <= 0 || Math.floor(number) !== number) return undefined
  if (typeof title !== 'string' || typeof url !== 'string') return undefined
  if (kind !== 'specialist' && kind !== 'web') return undefined
  if (!/^https?:\/\//i.test(url)) return undefined
  if (consultedAt !== undefined && typeof consultedAt !== 'string') return undefined
  const source: InquirySource = { number: number, title: title, url: url, kind: kind }
  if (typeof consultedAt === 'string') source.consultedAt = consultedAt
  return source
}

/** One tool activity as the hub sent it, or nothing when its shape is not the contract's. */
function cleanActivity(value: unknown): InquiryActivity | undefined {
  if (!isRecord(value)) return undefined
  const tool = value.tool
  const query = value.query
  const outcome = value.outcome
  const durationMs = value.durationMs
  if (typeof tool !== 'string' || typeof query !== 'string') return undefined
  if (outcome !== 'ok' && outcome !== 'error') return undefined
  if (typeof durationMs !== 'number' || !isFinite(durationMs) || durationMs < 0) return undefined
  return { tool: tool, query: query, outcome: outcome, durationMs: durationMs }
}

/** Keeps the valid entries of a list the hub sent; an absent or non-list field stays absent. */
function cleanList<T>(value: unknown, clean: (entry: unknown) => T | undefined): T[] | undefined {
  if (!Array.isArray(value)) return undefined
  const kept: T[] = []
  for (let index = 0; index < value.length; index++) {
    const entry = clean(value[index])
    if (entry !== undefined) kept.push(entry)
  }
  return kept
}

/** Keeps the first valid source of each number; later ones are dropped. */
function cleanSources(value: unknown): InquirySource[] | undefined {
  if (!Array.isArray(value)) return undefined
  const kept: InquirySource[] = []
  const seen: { [number: string]: boolean } = {}
  for (let index = 0; index < value.length; index++) {
    const source = cleanSource(value[index])
    if (source === undefined) continue
    const number = String(source.number)
    if (seen[number] === true) continue
    seen[number] = true
    kept.push(source)
  }
  return kept
}

/**
 * Checks a `POST /inquiries` reply at the hub boundary. Malformed optional data is dropped without failing the
 * answer, and a reply from an older hub, carrying none of it, comes back unchanged.
 */
export function cleanInquiryReply(value: unknown): InquiryReply {
  if (!isRecord(value)) return value as InquiryReply
  const reply: InquiryReply = { threadId: value.threadId as string, answer: value.answer as string }
  const sources = cleanSources(value.sources)
  if (sources !== undefined) reply.sources = sources
  const activity = cleanList(value.activity, cleanActivity)
  if (activity !== undefined) reply.activity = activity
  if (value.webSuggested === true) reply.webSuggested = true
  return reply
}

/** Resolves after `ms` milliseconds. */
export function sleep(ms: number): Promise<void> {
  return new Promise<void>(function (resolve) {
    setTimeout(resolve, ms)
  })
}

/**
 * The request the pane uses inside Word's Internet Explorer 11 webview. That browser answers a GET it has seen
 * from its cache when the server names no cache rule, so a poll would read the first answer for ever: every
 * GET gets an address of its own.
 */
export function xhrRequest(request: HttpRequest): Promise<HttpResponse> {
  return new Promise<HttpResponse>(function (resolve, reject) {
    const xhr = new XMLHttpRequest()
    REQUEST_COUNTER.count += 1
    const fresh = (request.url.indexOf('?') < 0 ? '?' : '&') + '_=' + new Date().getTime().toString(36) + REQUEST_COUNTER.count.toString(36)
    xhr.open(request.method, request.method === 'GET' ? request.url + fresh : request.url, true)
    for (const name in request.headers) {
      if (Object.prototype.hasOwnProperty.call(request.headers, name)) xhr.setRequestHeader(name, request.headers[name] as string)
    }
    xhr.onload = function () {
      resolve({ status: xhr.status, body: xhr.responseText })
    }
    xhr.onerror = function () {
      reject(new Error('sin respuesta del hub'))
    }
    xhr.ontimeout = xhr.onerror
    xhr.send(request.body)
  })
}
