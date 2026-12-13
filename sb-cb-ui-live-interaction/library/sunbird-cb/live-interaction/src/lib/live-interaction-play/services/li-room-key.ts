import { from, throwError } from 'rxjs'
import { LiLearnerHost } from '../models/li-learner.model'
import { LiContext, LiRole } from '../models/li-play.model'

/** base64url of the bytes, no padding */
function base64Url(bytes: Uint8Array): string {
  let binary = ''
  bytes.forEach(byte => {
    binary += String.fromCharCode(byte)
  })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/**
 * The room key of a Live Interaction of a batch session, as the RTS service makes it (cb-ext-rts-service
 * RTS-WebSocket-Protocol.md §2): the first 22 characters of base64url(SHA-256("programId|batchId|sessionId|groupId")).
 * The coordinator, the stage and every learner get the same key, so they meet in one room. Uses the browser's
 * crypto.subtle, which needs a secure context (https, or localhost).
 */
export async function liRoomKey(ctx: LiContext): Promise<string> {
  const subtle = typeof crypto !== 'undefined' && crypto.subtle ? crypto.subtle : null
  if (!subtle) {
    throw new Error('liRoomKey: crypto.subtle is not available (the page must be https or localhost)')
  }
  const source = `${ctx.programId}|${ctx.batchId}|${ctx.sessionId}|${ctx.groupId}`
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(source))
  return base64Url(new Uint8Array(digest)).slice(0, 22)
}

/** Who opens a query-mode socket: the signed-in user and the screen's fixed role */
export interface LiQuerySocketIdentity {
  roomKey: string
  userId: string
  /** the user's name, from their profile */
  name?: string
  role: LiRole
  /** STAGE: the read-only stage view of a coordinator */
  view?: 'DECK' | 'STAGE'
}

/**
 * The socket URL with the room and the user in the query (RTS protocol §1.3):
 * `wss://<domain>/rts/ws?roomKey=…&userId=…&name=…&role=COORDINATOR|PARTICIPANT[&view=STAGE]`. No join pass.
 */
export function liQuerySocketUrl(base: string, identity: LiQuerySocketIdentity): string {
  const params: string[] = [
    `roomKey=${encodeURIComponent(identity.roomKey)}`,
    `userId=${encodeURIComponent(identity.userId)}`,
  ]
  if (identity.name) {
    params.push(`name=${encodeURIComponent(identity.name)}`)
  }
  params.push(`role=${identity.role}`)
  if (identity.view === 'STAGE') {
    params.push('view=STAGE')
  }
  return `${base}${base.indexOf('?') >= 0 ? '&' : '?'}${params.join('&')}`
}

/**
 * The learner host for query mode (socketMode 'query'): the "join code" is the room key, made from the context; there
 * is no join call and no status lookup (Join is offered, and Not started shows after joining if the coordinator has
 * not begun). A portal provides it as LI_LEARNER_HOST with LIVE_INTERACTION_PLAY_CONFIG { socketMode: 'query' }.
 */
export function liQueryLearnerHost(): LiLearnerHost {
  return {
    getRtsCode: (ctx: LiContext) => from(liRoomKey(ctx)),
    join: () => throwError(new Error('Query mode connects without a join pass')),
  }
}
