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
  }
}

/**
 * validate's body with the ids (LI_VALIDATE_BODY_PATH); action and view as liValidateBody, the view only for the
 * coordinator (a learner's JOIN has none). No rtsCode: the ids name the session, and a join code in the options
 * is never sent.
 */
export function liValidateRequestBody(ctx: LiContext, options?: LiJoinOptions | null): LiValidateRequestBody {
  const { action, view } = liValidateBody(options).request
  const body: LiValidateRequestBody = {
    request: { programId: ctx.programId, batchId: ctx.batchId, sessionId: ctx.sessionId, rtsQuestionGroupId: ctx.groupId, action },
  }
  if (options && options.role === 'COORDINATOR') {
    body.request.view = view
  }
  return body
}

/** validate's body: the action (LAUNCH for the coordinator's deck, JOIN otherwise) and the view */
export function liValidateBody(options?: LiJoinOptions | null): { request: { action: 'LAUNCH' | 'JOIN', view: 'DECK' | 'STAGE' } } {
  return { request: { action: liValidateAction(options), view: options && options.view === 'STAGE' ? 'STAGE' : 'DECK' } }
}

/**
 * The refusal codes connect may answer with as a 200 result's liveStatus instead of an HTTP error, e.g.
 * {liveStatus: 'RTS_RUN_ENDED', message: 'This live interaction ended on 22 Dec 2026'}; the HTTP status each one
 * had as an error
 */
const LI_REFUSAL_STATUSES: { [code: string]: number } = {
  RUN_ENDED: 409,
  BATCH_CLOSED: 409,
  SESSION_NOT_LIVE: 409,
  NOT_ENROLLED: 403,
  FORBIDDEN: 403,
  INVALID_CODE: 400,
  TOO_MANY_REQUESTS: 429,
}

/** the name of the error liJoinResultFrom throws for a refusal that came back as a 200 result */
export const LI_JOIN_REFUSED = 'LiJoinRefused'

/**
 * A 200 connect whose result's liveStatus is a refusal code (RTS_RUN_ENDED, RTS_SESSION_NOT_LIVE, …) as the refused
 * call it stands for: shaped as the HTTP error (status, error.params.err = the code, error.params.errmsg = the
 * result's message), so liJoinRefusal, liRunStatusFromRefusal and liValidateErrorMessage read it the same way; null
 * when the result is not a refusal
 */
export function liJoinRefusalFromResult(body: any): any | null {
  const result = body && body.result && typeof body.result === 'object' ? body.result : body || {}
  const liveStatus = typeof result.liveStatus === 'string' ? result.liveStatus.trim().toUpperCase() : ''
  const code = liveStatus.replace(/^RTS_/, '')
  if (!liveStatus || !LI_REFUSAL_STATUSES[code]) {
    return null
  }
  const envelope = body && body.result && typeof body.result === 'object' ? body : { result }
  const message = typeof result.message === 'string' ? result.message : ''
  return {
    name: LI_JOIN_REFUSED,
    status: LI_REFUSAL_STATUSES[code],
    message: message || liveStatus,
    error: { ...envelope, params: { ...(envelope.params || {}), err: liveStatus, errmsg: message } },
  }
}

/**
 * validate's response (the platform envelope, or its result) as the join result. A result whose liveStatus is a
 * refusal code (liJoinRefusalFromResult) is thrown as that refusal, so a host's map(liJoinResultFrom) turns it into
 * the error its callers handle: the ended or waiting screen, the message, and no socket or reconnect.
 */
export function liJoinResultFrom(body: any): RtsJoinResult {
  const refusal = liJoinRefusalFromResult(body)
  if (refusal) {
    throw refusal
  }
  const result = body && body.result && typeof body.result === 'object' ? body.result : body || {}
  const join: RtsJoinResult = { pass: typeof result.pass === 'string' ? result.pass : '' }
  ;['role', 'roomKey', 'wsUrl', 'liveStatus', 'view', 'rtsCode', 'qrImage', 'qrData', 'title', 'launchedOn', 'userName', 'message'].forEach(key => {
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
  const status = join && join.liveStatus ? String(join.liveStatus).toUpperCase().replace(/^RTS_/, '') : ''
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
