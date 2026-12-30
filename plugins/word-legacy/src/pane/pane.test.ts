import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stylisticModule } from '../../package.json'
import * as word from '../word/word'
import { startPane } from './pane'

vi.mock('../word/word', function () {
  const suggestion = { id: 'card1', context: 'The blue boat.', anchor: 'blue', suggestedText: 'green', justification: 'Check it.', category: 'Style', severity: 'low', type: 'track-change' }
  const ledger = {
    schemaVersion: 1,
    entries: [{ analysisId: 'run', recordedAt: '2026-01-01T00:00:00.000Z', isSelection: false, suggestion: suggestion, review: { kind: 'pending' }, target: { paragraph: 0, text: 'blue', occurrence: 0 } }]
  }
  return {
    apply: vi.fn(), readMark: vi.fn(), updateMark: vi.fn(), documentId: vi.fn(), documentTitle: vi.fn(), hostInfo: vi.fn(), isTrackingOn: vi.fn(), readDocument: vi.fn(), readSelection: vi.fn(),
    resolveChange: vi.fn(), reveal: vi.fn(), saveLedger: vi.fn(function () { return Promise.resolve() }), watchSelection: vi.fn(),
    readInquiryDocument: vi.fn(function () { return Promise.resolve({ paragraphs: ['Anterior.', '', 'The blue boat.', '', 'Siguiente.'], place: { paragraph: 2, from: 4, to: 8 } }) }),
    listControlTags: function () { return Promise.resolve(['stylistic:track-change:card1']) },
    loadLedger: function () { return Promise.resolve(JSON.stringify(ledger)) },
    preferenceStorage: function () { return { get: function () { return undefined }, set: function () {} } }
  }
})

/** Every request the pane sent. */
const requests: { line: string; authorization?: string; body?: unknown }[] = []

/** What the fake hub answers to the availability check. */
const availability = { status: 200, body: '{"available":true}' }

/** Answers what the pane sends through XMLHttpRequest, as the hub would. */
class FakeXhr {
  status = 0
  responseText = ''
  onload: () => void = function () {}
  private line = ''
  private authorization?: string
  open(method: string, url: string): void { this.line = method + ' ' + url.replace(/^.*\/api\/v1/, '').replace(/\?.*$/, '') }
  setRequestHeader(name: string, value: string): void { if (name === 'Authorization') this.authorization = value }
  send(body?: string): void {
    requests.push({ line: this.line, authorization: this.authorization, body: body && JSON.parse(body) })
    this.status = this.line === 'GET /inquiries/availability' ? availability.status : 200
    this.responseText = this.line === 'GET /inquiries/availability' ? availability.body
      : this.line === 'POST /inquiries' ? '{"threadId":"t1","answer":"Because."}' : '{"correctionInstructions":null}'
    setTimeout(() => { this.onload() }, 0)
  }
}

/** Opens the pane the hub serves, with its token or without it, and waits until it is drawn. */
function openPane(token?: string): Promise<HTMLElement> {
  document.body.innerHTML = '<div id="app"></div>'
  document.head.innerHTML = token ? '<meta name="stylistic-hub-token" content="' + token + '">' : ''
  startPane()
  return pause().then(function () { return document.getElementById('app') as HTMLElement })
}

/** Lets the pending requests and promises finish. */
function pause(): Promise<void> {
  return new Promise<void>(function (resolve) { setTimeout(resolve, 20) })
}

/** The requests about inquiries, as "METHOD path". */
function inquiryLines(): string[] {
  return requests.map(function (request) { return request.line }).filter(function (line) { return line.indexOf('/inquiries') > 0 })
}

beforeEach(function () {
  requests.length = 0
  availability.status = 200
  availability.body = '{"available":true}'
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
})

afterEach(function () {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  document.body.innerHTML = ''
  document.head.innerHTML = ''
})

describe('the pane opened from the hub', () => {
  it('asks the hub for the scope the inquiries need', () => {
    expect(stylisticModule.requires.scopes).toEqual(['status', 'analyses', 'feedback', 'preferences', 'diagnostics', 'inquiries'])
  })

  it('asks a question about a restored card with the pane token, without touching Word', () => {
    return openPane('secret').then(function (app) {
      expect(inquiryLines()).toEqual(['GET /inquiries/availability'])
      ;(app.querySelector('.card-inquire .btn') as HTMLElement).click()
      const box = app.querySelector('.inquiry textarea') as HTMLTextAreaElement
      box.value = 'Why?'
      box.dispatchEvent(new Event('input'))
      expect(inquiryLines().length).toBe(1)
      ;(app.querySelector('.inquiry-composer .btn-primary') as HTMLElement).click()
      return pause().then(function () {
        expect((app.querySelector('.inquiry-answer') as HTMLElement).textContent).toBe('Because.')
        ;(app.querySelector('.inquiry-head .btn') as HTMLElement).click()
        expect(app.querySelectorAll('.card-pending').length).toBe(1)
        expect(inquiryLines()).toEqual(['GET /inquiries/availability', 'POST /inquiries'])
        expect(requests[requests.length - 1]).toEqual({
          line: 'POST /inquiries',
          authorization: 'Bearer secret',
          body: {
            question: 'Why?',
            card: { id: 'card1', type: 'track-change', category: 'Style', severity: 'low', context: 'The blue boat.', anchor: 'blue', suggestedText: 'green', justification: 'Check it.' },
            surrounding: { before: 'Anterior.\n\n\n\nThe ', after: ' boat.\n\n\n\nSiguiente.' }
          }
        })
        expect(word.readInquiryDocument).toHaveBeenCalledWith({ id: 'card1', context: 'The blue boat.', anchor: 'blue', suggestedText: 'green', justification: 'Check it.', category: 'Style', severity: 'low', type: 'track-change' })
        const untouched = [word.readDocument, word.readSelection, word.apply, word.resolveChange, word.reveal, word.saveLedger]
        for (let i = 0; i < untouched.length; i++) expect(untouched[i]).not.toHaveBeenCalled()
      })
    })
  })

  it('sends a new progressId per question when the hub announces progress', () => {
    availability.body = JSON.stringify({ available: true, progress: true, models: [{ id: 'a/one', name: 'Uno' }], defaultModel: 'a/one' })
    return openPane('secret').then(function (app) {
      ;(app.querySelector('.card-inquire .btn') as HTMLElement).click()
      const box = app.querySelector('.inquiry textarea') as HTMLTextAreaElement
      box.value = 'Why?'
      box.dispatchEvent(new Event('input'))
      ;(app.querySelector('.inquiry-composer .btn-primary') as HTMLElement).click()
      return pause().then(function () {
        const posts = requests.filter(function (request) { return request.line === 'POST /inquiries' })
        expect(posts).toHaveLength(1)
        expect((posts[0]?.body as { progressId?: string }).progressId).toMatch(/^[A-Za-z0-9-]{16,64}$/)
        expect((posts[0]?.body as { model?: string }).model).toBeUndefined()
      })
    })
  })

  it('sends the chosen model and a progressId through the pane hub client when the hub announced both', () => {
    availability.body = JSON.stringify({ available: true, progress: true, models: [{ id: 'a/one', name: 'Uno' }, { id: 'b/two', name: 'Dos' }], defaultModel: 'b/two' })
    return openPane('secret').then(function (app) {
      ;(app.querySelector('.card-inquire .btn') as HTMLElement).click()
      const select = app.querySelector('.inquiry-composer select') as HTMLSelectElement
      select.value = 'a/one'
      select.dispatchEvent(new Event('change'))
      const box = app.querySelector('.inquiry textarea') as HTMLTextAreaElement
      box.value = 'Why?'
      box.dispatchEvent(new Event('input'))
      ;(app.querySelector('.inquiry-composer .btn-primary') as HTMLElement).click()
      return pause().then(function () {
        const posts = requests.filter(function (request) { return request.line === 'POST /inquiries' })
        expect(posts).toHaveLength(1)
        expect((posts[0]?.body as { progressId?: string }).progressId).toMatch(/^[A-Za-z0-9-]{16,64}$/)
        expect((posts[0]?.body as { model?: string }).model).toBe('a/one')
      })
    })
  })

  it('restores the review without the entry when the module has no scope', () => {
    availability.status = 401
    return openPane('secret').then(function (app) {
      expect(app.querySelectorAll('.card-pending').length).toBe(1)
      expect(app.querySelector('.card-inquire')).toBeNull()
    })
  })

  it('restores the review without the entry, and says nothing, when there is no token', () => {
    return openPane().then(function (app) {
      expect(app.querySelectorAll('.card-pending').length).toBe(1)
      expect(app.querySelector('.card-inquire')).toBeNull()
      expect(app.querySelector('.statusbar')).toBeNull()
      expect(requests).toEqual([])
    })
  })
})
