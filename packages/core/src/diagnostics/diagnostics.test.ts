import { describe, expect, it } from 'vitest'
import { applyFailureLabel, buildApplyFailureBody, reportedStage, toReportedReason } from './diagnostics'

/** The host an apply-failure report names. */
const HOST = { addinVersion: '0.1.0', platform: 'PC', version: '16.0.9126' }

/** A report the tests start from. */
const REPORT = { suggestionId: 's1', documentId: 'doc', reason: 'not-found' as const, message: 'm' }

describe('toReportedReason', () => {
  it('reports a text that is gone or repeated as not found', () => {
    expect(toReportedReason('not-found')).toBe('not-found')
    expect(toReportedReason('ambiguous')).toBe('not-found')
    expect(toReportedReason('paragraph-changed')).toBe('not-found')
  })

  it('passes the two Word reasons through and does not report the document shape', () => {
    expect(toReportedReason('covered-by-existing-cc')).toBe('covered-by-existing-cc')
    expect(toReportedReason('command-error')).toBe('command-error')
    expect(toReportedReason('conflict')).toBeUndefined()
    expect(toReportedReason('unsupported-paragraph-edit')).toBeUndefined()
  })
})

describe('reportedStage', () => {
  it('keeps a known stage and says unknown for a missing one', () => {
    expect(reportedStage('context')).toBe('context')
    expect(reportedStage('anchor')).toBe('anchor')
    expect(reportedStage(undefined)).toBe('unknown')
  })
})

describe('applyFailureLabel', () => {
  it('trims and cuts a value, and says unknown for a blank one', () => {
    expect(applyFailureLabel('  abcdef  ', 3)).toBe('abc')
    expect(applyFailureLabel('   ', 3)).toBe('unknown')
    expect(applyFailureLabel('', 3)).toBe('unknown')
  })
})

describe('buildApplyFailureBody', () => {
  it('builds the hub body with the stage and the host', () => {
    expect(
      buildApplyFailureBody({ suggestionId: 's1', documentId: 'doc', reason: 'not-found', stage: 'anchor', message: 'Anchor no encontrado en el contexto' }, HOST)
    ).toEqual({
      suggestionId: 's1',
      documentId: 'doc',
      reason: 'not-found',
      stage: 'anchor',
      message: 'Anchor no encontrado en el contexto',
      addinVersion: '0.1.0',
      host: { platform: 'PC', version: '16.0.9126' }
    })
  })

  it('says unknown for a missing stage, a blank message and an unreadable host', () => {
    const body = buildApplyFailureBody({ ...REPORT, reason: 'command-error', message: '   ' }, { addinVersion: '', platform: '', version: '' })
    expect(body.stage).toBe('unknown')
    expect(body.message).toBe('unknown')
    expect(body.addinVersion).toBe('unknown')
    expect(body.host).toEqual({ platform: 'unknown', version: 'unknown' })
  })

  it('cuts the message to 500 and the labels to 64, and keeps the last 200 applied ids', () => {
    const applied: string[] = []
    for (let i = 0; i < 250; i++) applied.push('id' + i)
    const body = buildApplyFailureBody(
      { ...REPORT, reason: 'command-error', message: new Array(601).join('x'), appliedBefore: applied },
      { addinVersion: new Array(81).join('v'), platform: new Array(81).join('p'), version: 'q' }
    )
    expect(body.message.length).toBe(500)
    expect(body.addinVersion.length).toBe(64)
    expect(body.host.platform.length).toBe(64)
    expect(body.appliedBefore?.length).toBe(200)
    expect(body.appliedBefore?.[0]).toBe('id50')
  })

  it('cuts every field to the hub limits and fills blank ones', () => {
    const body = buildApplyFailureBody({ ...REPORT, message: new Array(601).join('m') }, { addinVersion: new Array(71).join('v'), platform: new Array(71).join('p'), version: '' })
    expect(body.message).toBe(new Array(501).join('m'))
    expect(body.addinVersion).toBe(new Array(65).join('v'))
    expect(body.host).toEqual({ platform: new Array(65).join('p'), version: 'unknown' })
  })

  it('sends a blank message as unknown so the hub does not reject it', () => {
    expect(buildApplyFailureBody({ ...REPORT, message: '   ' }, HOST).message).toBe('unknown')
  })

  it('sends the earlier applied ids', () => {
    expect(buildApplyFailureBody({ ...REPORT, appliedBefore: ['1111111111111111', '2222222222222222'] }, HOST).appliedBefore).toEqual(['1111111111111111', '2222222222222222'])
  })

  it('keeps the most recent 200 applied ids', () => {
    const ids: string[] = []
    for (let i = 0; i < 250; i++) ids.push('0000000000000' + i)
    expect(buildApplyFailureBody({ ...REPORT, appliedBefore: ids }, HOST).appliedBefore).toEqual(ids.slice(50))
  })

  it('leaves appliedBefore out when empty', () => {
    expect(buildApplyFailureBody({ ...REPORT, appliedBefore: [] }, HOST)).not.toHaveProperty('appliedBefore')
    expect(buildApplyFailureBody(REPORT, HOST)).not.toHaveProperty('appliedBefore')
  })
})
