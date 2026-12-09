// Pass mode's validate call (cb-ext-rts-service RTS-WebSocket-Protocol.md §1.1), as plain helpers a portal host uses
// with its own HttpClient: the path, the body, and reading the result or the refusal.
import { LiContext, LiRunStatus, RtsJoinResult } from '../models/li-play.model'
import { LiJoinOptions, liValidateAction } from '../tokens/li-play.tokens'
import { liJoinRefusal } from './li-learner-screen'

const RUN_STATUSES: LiRunStatus[] = ['WAITING', 'LIVE', 'PAUSED', 'ENDED']

/**
 * The context as validate's path: `program/{programId}/batch/{batchId}/session/{sessionId}/groups/{groupId}`. A host
 * hands it out as the "join code" (getRtsCode) and posts to `<base>/<path>/validate`.
 */
export function liValidatePath(ctx: LiContext): string {
  const part = (value: string) => encodeURIComponent(value || '')
  return `program/${part(ctx.programId)}/batch/${part(ctx.batchId)}/session/${part(ctx.sessionId)}/groups/${part(ctx.groupId)}`
}

/** the context back from liValidatePath; null when the string is not one */
export function liContextFromValidatePath(path: string): LiContext | null {
  const match = /^program\/([^/]+)\/batch\/([^/]+)\/session\/([^/]+)\/groups\/([^/]+)$/.exec(path || '')
  if (!match) {
    return null
  }
  const part = (value: string) => decodeURIComponent(value)
  return { programId: part(match[1]), batchId: part(match[2]), sessionId: part(match[3]), groupId: part(match[4]) }
}

/** The validate API's own path (ids in the body), under the portal's RTS proxy base, e.g. /apis/proxies/v8 */
export const LI_VALIDATE_BODY_PATH = '/rts/v1/live-interaction/connect'

/**
 * The body of POST /rts/v1/live-interaction/connect: where it runs, the form (rtsQuestionGroupId) and the action; the
 * coordinator's calls also say the view, a learner's JOIN says the 6-digit code instead.
 */
export interface LiValidateRequestBody {
  request: {
    programId: string
    batchId: string
    sessionId: string
    rtsQuestionGroupId: string
    action: 'LAUNCH' | 'JOIN'
    /** the coordinator's deck or stage view; not sent with a learner's JOIN */
    view?: 'DECK' | 'STAGE'
    /** a learner's JOIN: the 6-digit code from the QR */
    rtsCode?: string
  }
}

/**
 * validate's body with the ids (LI_VALIDATE_BODY_PATH); action and view as liValidateBody, the view only for the
 * coordinator (a learner's JOIN has none). rtsCode, given here or in options (a learner's JOIN), is sent only when
 * there is one.
 */
export function liValidateRequestBody(ctx: LiContext, options?: LiJoinOptions | null, rtsCode?: string | null): LiValidateRequestBody {
  const { action, view } = liValidateBody(options).request
  const body: LiValidateRequestBody = {
    request: { programId: ctx.programId, batchId: ctx.batchId, sessionId: ctx.sessionId, rtsQuestionGroupId: ctx.groupId, action },
  }
  if (options && options.role === 'COORDINATOR') {
    body.request.view = view
  }
  const code = rtsCode || (options && options.rtsCode)
  if (code) {
    body.request.rtsCode = code
  }
  return body
}

/** validate's body: the action (LAUNCH for the coordinator's deck, JOIN otherwise) and the view */
export function liValidateBody(options?: LiJoinOptions | null): { request: { action: 'LAUNCH' | 'JOIN', view: 'DECK' | 'STAGE' } } {
  return { request: { action: liValidateAction(options), view: options && options.view === 'STAGE' ? 'STAGE' : 'DECK' } }
}

/** validate's response (the platform envelope, or its result) as the join result */
export function liJoinResultFrom(body: any): RtsJoinResult {
  const result = body && body.result && typeof body.result === 'object' ? body.result : body || {}
  const join: RtsJoinResult = { pass: typeof result.pass === 'string' ? result.pass : '' }
  ;['role', 'roomKey', 'wsUrl', 'liveStatus', 'view', 'rtsCode', 'qrImage', 'qrData', 'title', 'launchedOn', 'userName'].forEach(key => {
    if (result[key] !== undefined && result[key] !== null && result[key] !== '') {
      (join as any)[key] = result[key]
    }
  })
  if (typeof result.expiresIn === 'number') {
    join.expiresIn = result.expiresIn
  }
  if (result.roomKey && !join.roomId) {
    join.roomId = result.roomKey
  }
  return join
}

/** a refused validate's message from the platform envelope (params.errmsg), or '' */
export function liValidateErrorMessage(error: any): string {
  const body = error && error.error
  const message = body && body.params && body.params.errmsg
  return typeof message === 'string' ? message : ''
}

/** the run's status from a successful validate: liveStatus, LIVE when it does not say (validate let the user in) */
export function liRunStatusFromJoin(join: RtsJoinResult | null | undefined): LiRunStatus {
  const status = join && join.liveStatus ? String(join.liveStatus).toUpperCase() : ''
  return RUN_STATUSES.indexOf(status as LiRunStatus) >= 0 ? status as LiRunStatus : 'LIVE'
}

/**
 * The run's status from a refused validate: 409 RTS_SESSION_NOT_LIVE → WAITING, RTS_RUN_ENDED / RTS_BATCH_CLOSED →
 * ENDED, 400 RTS_INVALID_CODE → LIVE (a learner's status lookup sends no code, and the code is checked only once the
 * run is live); null when the refusal says nothing about the status (not enrolled, a passing failure).
 */
export function liRunStatusFromRefusal(error: any): LiRunStatus | null {
  const refusal = liJoinRefusal(error)
  if (refusal === 'NOT_LIVE') {
    return 'WAITING'
  }
  if (refusal === 'INVALID_CODE') {
    return 'LIVE'
  }
  return refusal === 'ENDED' ? 'ENDED' : null
}
