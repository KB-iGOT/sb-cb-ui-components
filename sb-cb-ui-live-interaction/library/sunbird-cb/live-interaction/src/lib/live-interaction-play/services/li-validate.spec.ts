import {
  liContextFromValidatePath,
  liJoinResultFrom,
  liRunStatusFromJoin,
  liRunStatusFromRefusal,
  liValidateBody,
  liValidateErrorMessage,
  liValidatePath,
  liValidateRequestBody,
} from './li-validate'
import { liValidateAction } from '../tokens/li-play.tokens'

describe('validate helpers (pass mode, protocol §1.1)', () => {
  it('the path from the context, each id encoded', () => {
    expect(liValidatePath({ programId: 'do_P1', batchId: 'B1', sessionId: 'S1', groupId: 'grp A' }))
      .toBe('program/do_P1/batch/B1/session/S1/groups/grp%20A')
  })

  it('the action and view per screen: LAUNCH for the deck, JOIN for the stage and learners', () => {
    expect(liValidateAction({ role: 'COORDINATOR', view: 'DECK' })).toBe('LAUNCH')
    expect(liValidateBody({ role: 'COORDINATOR', view: 'DECK' })).toEqual({ request: { action: 'LAUNCH', view: 'DECK' } })
    expect(liValidateBody({ role: 'COORDINATOR', view: 'STAGE' })).toEqual({ request: { action: 'JOIN', view: 'STAGE' } })
    expect(liValidateBody({ role: 'PARTICIPANT' })).toEqual({ request: { action: 'JOIN', view: 'DECK' } })
    expect(liValidateBody(null)).toEqual({ request: { action: 'JOIN', view: 'DECK' } })
  })

  it('reads the result out of the platform envelope', () => {
    const body = { id: 'api.rts.validate', params: { status: 'successful' }, result: {
      pass: 'p-123', expiresIn: 60, wsUrl: '/rts/ws', role: 'PARTICIPANT', view: 'DECK', liveStatus: 'LIVE',
      launchedOn: '2026-12-03T05:57:00Z', userName: 'Meena', roomKey: 'exki63C8tZ8jB0scey4PRZ',
    } }
    expect(liJoinResultFrom(body)).toEqual({
      pass: 'p-123', expiresIn: 60, wsUrl: '/rts/ws', role: 'PARTICIPANT', view: 'DECK', liveStatus: 'LIVE',
      roomKey: 'exki63C8tZ8jB0scey4PRZ', roomId: 'exki63C8tZ8jB0scey4PRZ', launchedOn: '2026-12-03T05:57:00Z', userName: 'Meena',
    })
    expect(liJoinResultFrom({ pass: 'bare' })).toEqual({ pass: 'bare' })
  })

  it('the status: liveStatus on success, WAITING / ENDED from a 409, nothing from other refusals', () => {
    expect(liRunStatusFromJoin({ pass: 'p', liveStatus: 'live' })).toBe('LIVE')
    expect(liRunStatusFromJoin({ pass: 'p', liveStatus: 'WAITING' })).toBe('WAITING')
    expect(liRunStatusFromJoin({ pass: 'p' })).toBe('LIVE')
    const refused = (status: number, err: string) => ({ status, error: { params: { err } } })
    expect(liRunStatusFromRefusal(refused(409, 'RTS_SESSION_NOT_LIVE'))).toBe('WAITING')
    expect(liRunStatusFromRefusal(refused(409, 'RTS_RUN_ENDED'))).toBe('ENDED')
    // a learner's lookup sends no code; the code is checked only once the run is live
    expect(liRunStatusFromRefusal(refused(400, 'RTS_INVALID_CODE'))).toBe('LIVE')
    expect(liRunStatusFromRefusal(refused(429, 'RTS_TOO_MANY_REQUESTS'))).toBeNull()
    expect(liRunStatusFromRefusal(refused(403, 'RTS_NOT_ENROLLED'))).toBeNull()
    expect(liRunStatusFromRefusal(refused(503, 'RTS_TRY_AGAIN'))).toBeNull()
  })

  it('the context back from the path, and the body route\'s request with rtsQuestionGroupId', () => {
    const ctx = { programId: 'do_P 1', batchId: 'B1', sessionId: 'S1', groupId: 'grp/A' }
    expect(liContextFromValidatePath(liValidatePath(ctx))).toEqual(ctx)
    expect(liContextFromValidatePath('roomKey123')).toBeNull()
    expect(liValidateRequestBody(ctx, { role: 'COORDINATOR', view: 'DECK' })).toEqual({
      request: { programId: 'do_P 1', batchId: 'B1', sessionId: 'S1', rtsQuestionGroupId: 'grp/A', action: 'LAUNCH', view: 'DECK' },
    })
    expect(liValidateRequestBody(ctx, { role: 'COORDINATOR', view: 'STAGE' }).request).toEqual(
      expect.objectContaining({ action: 'JOIN', view: 'STAGE' }))
    // a learner's JOIN: the ids and the action only, no view, no rtsCode
    expect(liValidateRequestBody(ctx, { role: 'PARTICIPANT' })).toEqual({
      request: { programId: 'do_P 1', batchId: 'B1', sessionId: 'S1', rtsQuestionGroupId: 'grp/A', action: 'JOIN' },
    })
    expect(liValidateRequestBody(ctx, null).request).not.toHaveProperty('view')
    // a join code in the options is never sent
    expect(liValidateRequestBody(ctx, { role: 'PARTICIPANT', rtsCode: '054105' }).request).not.toHaveProperty('rtsCode')
    expect(liValidateRequestBody(ctx, { role: 'COORDINATOR', view: 'DECK' }).request).not.toHaveProperty('rtsCode')
  })

  it('reads a coordinator\'s join code and QR, and a refusal\'s message', () => {
    expect(liJoinResultFrom({ result: { pass: 'p', rtsCode: '275292', qrImage: 'data:image/png;base64,AA', title: 'T' } }))
      .toEqual({ pass: 'p', rtsCode: '275292', qrImage: 'data:image/png;base64,AA', title: 'T' })
    expect(liValidateErrorMessage({ status: 409, error: { params: { err: 'RTS_BATCH_CLOSED', errmsg: 'Batch has ended' } } }))
      .toBe('Batch has ended')
    expect(liValidateErrorMessage({ status: 0 })).toBe('')
  })
})
