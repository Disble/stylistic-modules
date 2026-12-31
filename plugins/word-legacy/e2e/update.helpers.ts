// Runs proposal updates in real Word 2016, pausing where an outside script must act in Word.
import 'promise-polyfill/src/polyfill'
import { apply, readMark, readParagraphs, resolveChange, updateMark } from '../src/word/word'
import type { Target } from '../src/domain/target/target.types'
import type { MarkReading } from '../src/word/word.types'
import { LINES, META, OTHER_META, PHASE_KEY, SAVE_READY, TAGS } from './update.constants'

/** Posts one log line to the page and the server. */
function log(line: string): void {
  const out = document.getElementById('out')
  if (out) out.innerText += line + '\n'
  const request = new XMLHttpRequest()
  request.open('POST', 'log', true)
  request.send(line)
}

/** Throws when a condition is false. */
function expect(condition: boolean, message: string): void {
  if (!condition) throw new Error(message)
}

/** Waits for the server to release a named pause. */
function waitSignal(name: string, n: number): Promise<string> {
  return new Promise<string>(function (resolve) {
    function poll(): void {
      const request = new XMLHttpRequest()
      request.open('GET', 'signal?name=' + encodeURIComponent(name) + '&n=' + n + '&t=' + new Date().getTime(), true)
      request.onreadystatechange = function () {
        if (request.readyState !== 4) return
        if (request.status === 200) {
          const text = request.responseText.replace(/^\s+|\s+$/g, '')
          if (text !== '' && text !== 'wait') { resolve(text); return }
        }
        window.setTimeout(poll, 300)
      }
      request.send()
    }
    poll()
  })
}

/** Finds the paragraph holding a marker. */
function paragraphWith(texts: string[], marker: string): number {
  for (let i = 0; i < texts.length; i++) if ((texts[i] as string).indexOf(marker) >= 0) return i
  throw new Error('No paragraph with ' + marker)
}

/** Builds the target of a unique phrase in a paragraph. */
function targetOf(texts: string[], marker: string, text: string): Target {
  return { paragraph: paragraphWith(texts, marker), text: text, occurrence: 0, occurrences: 1 }
}

/** Returns one paragraph text or throws. */
function textAt(texts: string[], paragraph: number): string {
  const text = texts[paragraph]
  if (text === undefined) throw new Error('No paragraph ' + paragraph)
  return text
}

/** Runs one case and posts PASS or FAIL. */
function runCase(name: string, run: () => Promise<string>): Promise<void> {
  return run().then(
    function (info) { log('PASS ' + name + ' ' + info) },
    function (error: Error) { log('FAIL ' + name + ' ' + error.name + ': ' + error.message) }
  )
}

/** Checks a mark reading against expected fields. */
function check(reading: MarkReading, present: boolean, proposal: string | undefined, originalText: string, comment = false): void {
  expect(reading.present === present, 'present=' + reading.present)
  expect(reading.proposal === proposal, 'proposal=' + reading.proposal)
  expect(reading.originalText === originalText, 'originalText=' + reading.originalText)
  expect((reading.hasComment === true) === comment, 'hasComment=' + reading.hasComment)
}

/** Replaces the document with the synthetic test document. */
function seed(): Promise<void> {
  let html = ''
  for (let i = 0; i < LINES.length; i++) html += '<p>' + (LINES[i] as string) + '</p>'
  return Word.run(function (context) {
    context.document.body.insertHtml(html, 'Replace')
    return context.sync().then(function () { return undefined })
  })
}

/** Reads whether a phrase is bold or italic. */
function readFormat(paragraph: number, text: string): Promise<{ bold: boolean; italic: boolean }> {
  return Word.run(function (context) {
    const all = context.document.body.paragraphs
    context.load(all, 'items')
    return context.sync().then(function () {
      const item = all.items[paragraph]
      if (!item) throw new Error('No paragraph ' + paragraph)
      const hits = item.search(text, { matchCase: true })
      context.load(hits, 'items')
      return context.sync().then(function () {
        const range = hits.items[0]
        if (!range) throw new Error('No hit ' + text)
        range.font.load('bold,italic')
        return context.sync().then(function () {
          return { bold: range.font.bold === true, italic: range.font.italic === true }
        })
      })
    })
  })
}

/** Mark with comment: text to text, deletion, bold, italic, back to text, restore and accept. */
function caseA(): Promise<string> {
  const tag = 'stylistic:track-change:a-e2e'
  const comment = '[estilo]\nPrimera propuesta.'
  return readParagraphs().then(function (texts) {
    const target = targetOf(texts, 'Case a:', 'original')
    return apply(target, { kind: 'replace', text: 'first', comment: comment, tag: tag }, META, false)
      .then(function () { return readMark(tag, target, false) })
      .then(function (reading) {
        check(reading, true, 'first', 'original', true)
        return readParagraphs()
      })
      .then(function (next) { expect(textAt(next, target.paragraph) === 'Case a: alpha first omega.', 'first text') })
      .then(function () {
        return updateMark(tag, target, { kind: 'replace', text: 'second', comment: comment, tag: tag }, META)
      })
      .then(function () { return readMark(tag, target, false) })
      .then(function (reading) { check(reading, true, 'second', 'original', true) })
      .then(function () {
        return updateMark(tag, target, { kind: 'replace', text: '', comment: comment, tag: tag }, META)
      })
      .then(function () { return readMark(tag, target, false) })
      .then(function (reading) { check(reading, true, '', 'original', true) })
      .then(function () { return updateMark(tag, target, { kind: 'bold', comment: comment, tag: tag }, META) })
      .then(function () { return readMark(tag, target, false) })
      .then(function (reading) { check(reading, true, undefined, 'original', true) })
      .then(function () { return readFormat(target.paragraph, 'original') })
      .then(function (format) { expect(format.bold && !format.italic, 'bold format: ' + JSON.stringify(format)) })
      .then(function () { return updateMark(tag, target, { kind: 'italic', comment: comment, tag: tag }, META) })
      .then(function () { return readMark(tag, target, false) })
      .then(function (reading) { check(reading, true, undefined, 'original', true) })
      .then(function () { return readFormat(target.paragraph, 'original') })
      .then(function (format) { expect(format.italic && !format.bold, 'italic format: ' + JSON.stringify(format)) })
      .then(function () {
        return updateMark(tag, target, { kind: 'replace', text: 'third', comment: comment, tag: tag }, META)
      })
      .then(function () { return readMark(tag, target, false) })
      .then(function (reading) { check(reading, true, 'third', 'original', true) })
      .then(function () { return readFormat(target.paragraph, 'third') })
      .then(function (format) { expect(!format.bold && !format.italic, 'plain format: ' + JSON.stringify(format)) })
      .then(function () {
        return updateMark(tag, target, { kind: 'replace', text: 'first', comment: comment, tag: tag }, META)
      })
      .then(function () { return readMark(tag, target, false) })
      .then(function (reading) { check(reading, true, 'first', 'original', true) })
      .then(function () {
        return updateMark(tag, target, { kind: 'replace', text: 'final', comment: comment, tag: tag }, META)
      })
      .then(function () { return readMark(tag, target, false) })
      .then(function (reading) { check(reading, true, 'final', 'original', true) })
      .then(function () { return resolveChange(tag, 'accept') })
      .then(function () { return readParagraphs() })
      .then(function (final) {
        const text = textAt(final, target.paragraph)
        expect(text === 'Case a: alpha final omega.', 'after accept: ' + text)
        return 'text="' + text + '" comment=kept transitions=text>text>deletion>bold>italic>text>initial>text action=accept'
      })
  })
}

/** Mark without comment changed and rejected, returning the exact original. */
function caseB(): Promise<string> {
  const tag = 'stylistic:track-change:b-e2e'
  return readParagraphs().then(function (texts) {
    const target = targetOf(texts, 'Case b:', 'original')
    return apply(target, { kind: 'replace', text: 'first', tag: tag }, META, false)
      .then(function () { return readMark(tag, target, false) })
      .then(function (reading) { check(reading, true, 'first', 'original', false) })
      .then(function () { return updateMark(tag, target, { kind: 'replace', text: 'second', tag: tag }, META) })
      .then(function () { return readMark(tag, target, false) })
      .then(function (reading) { check(reading, true, 'second', 'original', false) })
      .then(function () { return resolveChange(tag, 'reject') })
      .then(function () { return readParagraphs() })
      .then(function (final) {
        const text = textAt(final, target.paragraph)
        expect(text === 'Case b: bravo original delta.', 'after reject: ' + text)
        return readMark(tag, target, false).then(function (reading) {
          expect(!reading.present && reading.original === 'intact', 'mark remains after reject')
          return 'text="' + text + '" comment=absent action=reject'
        })
      })
  })
}

/** Two marks in one paragraph: changing one leaves the comment-bearing neighbour identical. */
function caseD(): Promise<string> {
  const firstTag = 'stylistic:track-change:d1-e2e'
  const secondTag = 'stylistic:track-change:d2-e2e'
  const neighbourComment = '[estilo]\nVecina.'
  return readParagraphs().then(function (texts) {
    const first = targetOf(texts, 'Case d:', 'one')
    const second: Target = { paragraph: first.paragraph, text: 'two', occurrence: 0, occurrences: 1 }
    return apply(first, { kind: 'replace', text: 'uno', tag: firstTag }, META, false)
      .then(function () { return apply(second, { kind: 'replace', text: 'dos', comment: neighbourComment, tag: secondTag }, META, false) })
      .then(function () { return readMark(secondTag, second, false) })
      .then(function (before) {
        check(before, true, 'dos', 'two', true)
        return updateMark(firstTag, first, { kind: 'replace', text: 'eins', tag: firstTag }, META)
          .then(function () { return readMark(secondTag, second, false) })
          .then(function (after) {
            check(after, true, 'dos', 'two', true)
            return readParagraphs()
          })
          .then(function (mid) {
            const text = textAt(mid, first.paragraph)
            expect(text === 'Case d: eins dos three.', 'mid text: ' + text)
            return resolveChange(firstTag, 'reject')
              .then(function () { return resolveChange(secondTag, 'reject') })
              .then(function () { return readParagraphs() })
              .then(function (final) {
                const restored = textAt(final, first.paragraph)
                expect(restored === 'Case d: one two three.', 'restored: ' + restored)
                return 'changed="eins" neighbour="dos" comment=kept mid="' + text + '" final="' + restored + '"'
              })
          })
      })
  })
}

/** Another author's change outside the edited mark survives the update and accept. */
function caseForeign(): Promise<string> {
  return readParagraphs().then(function (texts) {
    const foreign = targetOf(texts, 'Case f:', 'outside')
    const own = targetOf(texts, 'Case f:', 'own')
    return apply(foreign, { kind: 'replace', text: 'ajena', tag: TAGS.foreign }, OTHER_META, false)
      .then(function () { return readMark(TAGS.foreign, foreign, false) })
      .then(function (reading) { check(reading, true, 'ajena', 'outside', false) })
      .then(function () { return apply(own, { kind: 'replace', text: 'propia', tag: TAGS.own }, META, false) })
      .then(function () { return updateMark(TAGS.own, own, { kind: 'replace', text: 'cambiada', tag: TAGS.own }, META) })
      .then(function () { return readMark(TAGS.foreign, foreign, false) })
      .then(function (reading) { check(reading, true, 'ajena', 'outside', false) })
      .then(function () { return readParagraphs() })
      .then(function (mid) {
        const text = textAt(mid, own.paragraph)
        expect(text === 'Case f: cambiada mark and ajena word.', 'mid text: ' + text)
        return resolveChange(TAGS.own, 'accept')
          .then(function () { return readMark(TAGS.foreign, foreign, false) })
          .then(function (reading) { check(reading, true, 'ajena', 'outside', false) })
          .then(function () { return readParagraphs() })
          .then(function (accepted) {
            const text2 = textAt(accepted, own.paragraph)
            expect(text2 === 'Case f: cambiada mark and ajena word.', 'after accept: ' + text2)
            return resolveChange(TAGS.foreign, 'reject')
              .then(function () { return readParagraphs() })
              .then(function (final) {
                const restored = textAt(final, own.paragraph)
                expect(restored === 'Case f: cambiada mark and outside word.', 'final text: ' + restored)
                return 'own="cambiada" foreign="ajena" survived=true mid="' + text + '" final="' + restored + '"'
              })
          })
      })
  })
}

/** Pauses for the script to undo once back to the previous proposal. */
function caseUndo(): Promise<string> {
  return readParagraphs().then(function (texts) {
    const target = targetOf(texts, 'Case undo:', 'undo original')
    return apply(target, { kind: 'replace', text: 'undo first', tag: TAGS.undo }, META, false)
      .then(function () { return updateMark(TAGS.undo, target, { kind: 'replace', text: 'undo second', tag: TAGS.undo }, META) })
      .then(function () { return readMark(TAGS.undo, target, false) })
      .then(function (reading) {
        check(reading, true, 'undo second', 'undo original', false)
        log('READY undo 1 tag=' + TAGS.undo + ' previous="undo first" current="undo second"')
        return waitSignal('undo', 1)
      })
      .then(function (signal) {
        const match = /^go\s+(\d+)$/.exec(signal)
        if (!match) throw new Error('Bad undo signal: ' + signal)
        const steps = match[1] as string
        return readMark(TAGS.undo, target, false).then(function (reading) {
          check(reading, true, 'undo first', 'undo original', false)
          return readParagraphs().then(function (final) {
            const text = textAt(final, target.paragraph)
            expect(text === 'Case undo: undo first tail.', 'text: ' + text)
            expect(steps === '1', 'needed ' + steps + ' Ctrl+Z steps')
            return 'steps=' + steps + ' proposal="undo first" text="' + text + '"'
          })
        })
      })
  })
}

/** Stores the phase marker in the document settings. */
function savePhase(value: string): Promise<void> {
  return new Promise<void>(function (resolve, reject) {
    const settings = Office.context.document.settings
    settings.set(PHASE_KEY, value)
    settings.saveAsync(function (result) {
      if (result.status === Office.AsyncResultStatus.Succeeded) resolve()
      else reject(new Error(result.error ? result.error.message : 'settings save failed'))
    })
  })
}

/** Marks the save case and pauses for save, close and reopen. */
function caseSaveSetup(): Promise<string> {
  return readParagraphs().then(function (texts) {
    const target = targetOf(texts, 'Case save:', 'save original')
    return apply(target, { kind: 'replace', text: 'save first', tag: TAGS.save }, META, false)
      .then(function () { return readMark(TAGS.save, target, false) })
      .then(function (reading) {
        check(reading, true, 'save first', 'save original', false)
        return savePhase(SAVE_READY)
      })
      .then(function () {
        log('READY save 1 tag=' + TAGS.save + ' proposal="save first"')
        return waitSignal('save', 1)
      })
      .then(function () { return 'save-ready' })
  })
}

/** After reopen, changes the mark once more, accepts and logs DONE. */
function resumeSave(): Promise<void> {
  return readParagraphs().then(function (texts) {
    const target = targetOf(texts, 'Case save:', 'save original')
    return readMark(TAGS.save, target, false)
      .then(function (reading) {
        check(reading, true, 'save first', 'save original', false)
        return updateMark(TAGS.save, target, { kind: 'replace', text: 'save final', tag: TAGS.save }, META)
      })
      .then(function () { return resolveChange(TAGS.save, 'accept') })
      .then(function () { return readParagraphs() })
      .then(function (final) {
        const text = textAt(final, target.paragraph)
        expect(text === 'Case save: save final tail.', 'text: ' + text)
        log('PASS save text="' + text + '" before="save first" after="save final" reopened=true')
      })
  }).then(
    function () { log('DONE update-e2e') },
    function (error: Error) {
      log('FAIL save ' + error.name + ': ' + error.message)
      log('DONE update-e2e')
    }
  )
}

/** Seeds the document and runs the cases and pauses in order. */
function runFresh(): Promise<void> {
  return seed()
    .then(function () { return readParagraphs() })
    .then(function (texts) { log('SEED texts=' + JSON.stringify(texts)) })
    .then(function () { return runCase('a', caseA) })
    .then(function () { return runCase('b', caseB) })
    .then(function () { return runCase('d', caseD) })
    .then(function () { return runCase('foreign', caseForeign) })
    .then(function () { return runCase('undo', caseUndo) })
    .then(function () {
      return caseSaveSetup().then(undefined, function (error: Error) {
        log('FAIL save-setup ' + error.name + ': ' + error.message)
      })
    })
    .then(undefined, function (error: Error) {
      log('FATAL ' + error.name + ': ' + error.message)
      log('DONE update-e2e')
    })
}

/** Reads the saved phase and resumes or starts fresh. */
function boot(): void {
  const settings = Office.context.document.settings
  const phase = settings ? settings.get(PHASE_KEY) : undefined
  log('BOOT phase=' + String(phase === undefined ? 'fresh' : phase))
  if (phase === SAVE_READY) resumeSave()
  else runFresh()
}

/** Starts the update page check when Office is ready. */
export function startUpdateCheck(): void {
  Office.initialize = function () {
    boot()
  }
}
