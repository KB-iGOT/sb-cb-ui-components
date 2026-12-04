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

/** validate's body: the action (LAUNCH for the coordinator's deck, JOIN otherwise) and the view */
export function liValidateBody(options?: LiJoinOptions | null): { request: { action: 'LAUNCH' | 'JOIN', view: 'DECK' | 'STAGE' } } {
  return { request: { action: liValidateAction(options), view: options && options.view === 'STAGE' ? 'STAGE' : 'DECK' } }
}

/** validate's response (the platform envelope, or its result) as the join result */
export function liJoinResultFrom(body: any): RtsJoinResult {
  const result = body && body.result && typeof body.result === 'object' ? body.result : body || {}
  const join: RtsJoinResult = { pass: typeof result.pass === 'string' ? result.pass : '' }
  ;['role', 'roomKey', 'wsUrl', 'liveStatus', 'view'].forEach(key => {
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

/** the run's status from a successful validate: liveStatus, LIVE when it does not say (validate let the user in) */
export function liRunStatusFromJoin(join: RtsJoinResult | null | undefined): LiRunStatus {
  const status = join && join.liveStatus ? String(join.liveStatus).toUpperCase() : ''
  return RUN_STATUSES.indexOf(status as LiRunStatus) >= 0 ? status as LiRunStatus : 'LIVE'
}

/**
 * The run's status from a refused validate: 409 RTS_SESSION_NOT_LIVE → WAITING, RTS_RUN_ENDED / RTS_BATCH_CLOSED →
 * ENDED; null when the refusal says nothing about the status (not enrolled, a passing failure).
 */
export function liRunStatusFromRefusal(error: any): LiRunStatus | null {
  const refusal = liJoinRefusal(error)
  if (refusal === 'NOT_LIVE') {
    return 'WAITING'
  }
  return refusal === 'ENDED' ? 'ENDED' : null
}
