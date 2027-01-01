// Stylistic Hub API v1 for every plugin. The transport is injected, so each host sends requests its own way; the
// default is XMLHttpRequest, because Internet Explorer 11 has no fetch. This package must stay ES5: the plugin for
// old Word bundles it.
import type { HubOptions, Hub, HttpRequest, HubError, Readiness, HubStatus, HubAnalysis, HubAnalysisRequestBody, InquiryAvailability, UserPreferences } from './hub.types'
import { RETRY_WAITS, TITLE_MIN_VERSION, TITLE_MAX_LENGTH, TOKEN_META_NAME, UNREACHABLE } from './hub.constants'
import { xhrRequest, sleep, hubError, problemCode, problemDetail, isVersionAtLeast, cleanInquiryAvailability, cleanInquiryProgress, cleanInquiryReply, cleanInquiryRequest } from './hub.helpers'

/** What a hub announced the last time it was asked, keyed by address and token. */
interface Announcement {
  key: string
  allowProgress: boolean
  allowModels: boolean
  allowAlternatives: boolean
  allowProposalText: boolean
}

/** Shared by every client, because a host may build one for each operation; only the last pair asked is kept. */
let lastAnnouncement: Announcement | undefined

/** Counts every availability request started, so only the last one started may write the announcement. */
let availabilitySequence = 0

/** The key of one hub and token; another hub or token has not announced anything. */
function announcementKey(options: HubOptions): string {
  return options.baseUrl + '\n' + options.token
}

/** What this hub and token announced last, if anything. */
function readAnnouncement(key: string): Announcement | undefined {
  const entry = lastAnnouncement
  return entry && entry.key === key ? entry : undefined
}

/** Remembers what this hub and token announced, replacing any older hub and token. */
function writeAnnouncement(key: string, allowProgress: boolean, allowModels: boolean, allowAlternatives: boolean, allowProposalText: boolean): void {
  lastAnnouncement = { key: key, allowProgress: allowProgress, allowModels: allowModels, allowAlternatives: allowAlternatives, allowProposalText: allowProposalText }
}

/** Hub API v1 client. Every method returns a Promise. */
export function createHub(options: HubOptions): Hub {
  const send = options.request || xhrRequest
  const wait = options.wait || sleep
  const key = announcementKey(options)

  function call<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, payload?: unknown): Promise<T> {
    const headers: { [name: string]: string } = { Accept: 'application/json' }
    // A pane the hub did not serve has no token: the request goes out unsigned and the hub answers 401.
    if (options.token) headers['Authorization'] = 'Bearer ' + options.token
    const request: HttpRequest = { method: method, url: options.baseUrl + path, headers: headers }
    if (payload !== undefined) {
      headers['Content-Type'] = 'application/json'
      request.body = JSON.stringify(payload)
    }
    return send(request).then(function (response) {
      if (response.status < 200 || response.status >= 300) throw hubError(problemDetail(response), response.status, problemCode(response))
      return (response.body ? JSON.parse(response.body) : undefined) as T
    })
  }

  /** Whether an error answer is final: a 4xx other than 408 and 429. No answer and 5xx are worth asking again. */
  function isFinalError(error: HubError): boolean {
    const status = error.status
    return status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 429
  }

  /** Runs `run`, retrying after 1, 2 and 4 seconds; a 4xx other than 408 and 429 is final. */
  function retrying<T>(run: () => Promise<T>): Promise<T> {
    function attempt(count: number): Promise<T> {
      return run().then(undefined, function (error: HubError) {
        if (isFinalError(error) || count >= RETRY_WAITS.length) throw error
        return wait(RETRY_WAITS[count] as number).then(function () {
          return attempt(count + 1)
        })
      })
    }
    return attempt(0)
  }

  function status(): Promise<Readiness> {
    return call<HubStatus>('GET', '/status').then(
      function (found): Readiness {
        // A proxy or another program on the port can answer 200 with something that is not a status.
        if (!found || !found.analysis) return { ready: false, reason: UNREACHABLE + 'respuesta no reconocida' }
        return found.analysis.ready
          ? { ready: true, version: found.version }
          : { ready: false, reason: found.analysis.reason, version: found.version }
      },
      function (error: Error): Readiness {
        return { ready: false, reason: UNREACHABLE + error.message }
      }
    )
  }

  /** Reads the availability route and remembers what it announced for later questions. */
  function inquiryAvailability(): Promise<InquiryAvailability> {
    const sequence = ++availabilitySequence
    return call<unknown>('GET', '/inquiries/availability').then(
      function (result) {
        const availability = cleanInquiryAvailability(result)
        if (sequence === availabilitySequence) {
          writeAnnouncement(key, availability.available && availability.progress, availability.available && availability.models !== undefined, availability.available && availability.alternatives === true, availability.available && availability.proposalText === true)
        }
        return availability
      },
      function (error: HubError) {
        if (!isFinalError(error)) throw error
        if (sequence === availabilitySequence) writeAnnouncement(key, false, false, false, false)
        return { available: false, progress: false }
      }
    )
  }

  return {
    status: status,
    start: function (documentId, body) {
      const post = function (title: string | undefined): Promise<HubAnalysis> {
        const sent: HubAnalysisRequestBody = { genre: body.genre, chunks: body.chunks }
        if (title !== undefined) sent.title = title
        return retrying(function () {
          return call<HubAnalysis>('POST', '/documents/' + encodeURIComponent(documentId) + '/analyses', sent)
        })
      }
      if (!body.title) return post(undefined)
      const title = body.title
      return status().then(function (found) {
        return post(isVersionAtLeast(found.version, TITLE_MIN_VERSION) ? title.slice(0, TITLE_MAX_LENGTH) : undefined)
      })
    },
    poll: function (analysisId) {
      return retrying(function () {
        return call<HubAnalysis>('GET', '/analyses/' + encodeURIComponent(analysisId))
      })
    },
    cancel: function (analysisId) {
      return call<HubAnalysis>('POST', '/analyses/' + encodeURIComponent(analysisId) + '/cancel').then(function () {
        return undefined
      })
    },
    canInquire: function () {
      return inquiryAvailability().then(function (availability) { return availability.available === true })
    },
    inquiryAvailability: inquiryAvailability,
    inquiryProgress: function (progressId) {
      return call<unknown>('GET', '/inquiries/progress/' + encodeURIComponent(progressId)).then(cleanInquiryProgress)
    },
    inquiryStop: function (progressId) {
      return call<unknown>('DELETE', '/inquiries/progress/' + encodeURIComponent(progressId)).then(function () {
        return undefined
      })
    },
    inquire: function (body) {
      const announced = readAnnouncement(key)
      return call<unknown>('POST', '/inquiries', cleanInquiryRequest(body, announced ? announced.allowProgress : false, announced ? announced.allowModels : false, announced ? announced.allowAlternatives : false, announced ? announced.allowProposalText : false)).then(cleanInquiryReply)
    },
    preferences: function () {
      return call<UserPreferences>('GET', '/preferences')
    },
    savePreferences: function (correctionInstructions) {
      return call<UserPreferences>('PUT', '/preferences', { correctionInstructions: correctionInstructions })
    },
    reportApplyFailure: function (body) {
      // Fire and forget: a hub without the route (404) or a transport error must never reach the user.
      return call<unknown>('POST', '/diagnostics/apply-failures', body).then(
        function () {
          return undefined
        },
        function () {
          return undefined
        }
      )
    },
    feedback: function (suggestionId, action, comment, proposal, consulted) {
      const body: { suggestionId: string; action: string; comment?: string; proposal?: { text: string; origin: string }; consulted?: boolean } = { suggestionId: suggestionId, action: action }
      const text = (comment || '').replace(/^\s+|\s+$/g, '')
      if (text) body.comment = text
      const announced = readAnnouncement(key)
      if (proposal && announced && announced.allowProposalText && typeof proposal.text === 'string' && (proposal.origin === 'alternative' || proposal.origin === 'author')) {
        body.proposal = { text: proposal.text, origin: proposal.origin }
      }
      if (consulted === true && announced && announced.allowProposalText) body.consulted = true
      return call<unknown>('POST', '/feedback', body).then(function () {
        return undefined
      })
    }
  }
}

/** The hub serves the pane and injects its bearer token as `<meta name="stylistic-hub-token">`. */
export function readToken(doc: Pick<Document, 'querySelector'>): string {
  const meta = doc.querySelector('meta[name="' + TOKEN_META_NAME + '"]')
  const content = ((meta && meta.getAttribute('content')) || '').replace(/^\s+|\s+$/g, '')
  if (!content) {
    throw new Error('Este panel no recibió el token de Stylistic Hub. Ábrelo desde el hub para analizar.')
  }
  return content
}