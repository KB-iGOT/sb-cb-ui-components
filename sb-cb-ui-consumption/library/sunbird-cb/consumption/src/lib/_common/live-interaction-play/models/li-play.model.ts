// Run-time (play) models for a Live Interaction: the RTS socket frames and the state the screens read.
// See LIVE_INTERACTION_SCREENS_SPEC.md §4 and LIVE_INTERACTION_RUNTIME_SPEC.md §3.
import { LiOption, LiQuestion, LiQuestionMode, LiQuestionType } from '../../live-interaction/models/live-interaction.model'

/** Which Live Interaction of which batch session is being run */
export interface LiContext {
  programId: string
  batchId: string
  sessionId: string
  groupId: string
}

/** idle before the first connect; closed when stopped (ended, full, left) or after the last failed reconnect */
export type LiConnectionState = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed'

export type LiRole = 'COORDINATOR' | 'PARTICIPANT'

/** WAITING → LIVE ⇄ PAUSED (coordinator away) → ENDED */
export type LiRunStatus = 'WAITING' | 'LIVE' | 'PAUSED' | 'ENDED'

/** Why the connection is not coming back by itself */
export type LiConnectionProblem = 'UNREACHABLE' | 'FULL'

export type LiCoordinatorTab = 'lobby' | 'deck' | 'reports'

export type LiPlayView = 'coordinator' | 'stage'

/** A participant in the lobby or the participants panel */
export interface LiPerson {
  userId: string
  name: string
  /** B22; initials show without it */
  avatarUrl?: string
  /** B22 */
  designation?: string
  /** epoch ms or ISO date-time (B9); the row shows no time without it */
  joinedAt?: number | string
  /** false after PARTICIPANT_LEFT: the row stays with a grey Left chip */
  connected: boolean
}

/** The live question as the RTS doc sends it (currentPush / QUESTION_PUSHED). Read by later screens. */
export interface LiPush {
  pushId: string
  /** B14 */
  questionIndex?: number
  questionId?: string
  type: LiQuestionType
  mode?: LiQuestionMode
  text: string
  options?: (LiOption | string)[]
  maxChars?: number
  /** epoch ms or ISO; null or absent: no time limit */
  endsAt?: number | string | null
  answersOpen: boolean
  [key: string]: any
}

/** A completed question (B14) */
export interface LiPushSummary {
  pushId: string
  questionIndex?: number
  closedAt?: number | string
  total?: number
}

/** Counts / top words / total for the live question */
export interface LiResults {
  total?: number
  counts?: number[] | Record<string, number>
  words?: [string, number][]
  [key: string]: any
}

export interface LiTextAnswer {
  text: string
  name?: string
  /** B20 */
  answeredAt?: number | string
}

export interface LiMyAnswer {
  status: string
  [key: string]: any
}

export interface LiPlayError {
  code: string
  message: string
}

/** Everything the play screens read. The containers read it only through RtsSessionStore. */
export interface LiPlayState {
  connection: LiConnectionState
  /** set when the connection has stopped and needs the user (Retry) or nothing can be done (full) */
  connectionProblem: LiConnectionProblem | null
  role: LiRole | null
  status: LiRunStatus | null
  roomId: string | null
  /** who is connected right now */
  connected: number
  /** newest first; people who left stay with connected = false */
  participants: LiPerson[]
  push: LiPush | null
  pushes: LiPushSummary[]
  results: LiResults | null
  /** answered count from LIVE_STATS */
  responded: number
  respondents: LiPerson[]
  textAnswers: LiTextAnswer[]
  resultsShown: boolean
  revealed: boolean
  correct: string[] | null
  myAnswer: LiMyAnswer | null
  error: LiPlayError | null
}

/**
 * One socket frame. Server events are {event, roomId, ts, data}; replies to a request are <EVENT>_RESULT
 * with the request's requestId and a status (OK / ERROR) plus error; client requests are {event, requestId, data}.
 */
export interface RtsFrame<T = any> {
  event: string
  requestId?: string
  roomId?: string
  /** server time, epoch ms or ISO */
  ts?: number | string
  status?: 'OK' | 'ERROR' | string
  error?: { code?: string, message?: string } | null
  data?: T
}

/** POST /rts/v1/join: a single-use pass, valid for 60 s, and the user's role */
export interface RtsJoinResult {
  pass: string
  role?: LiRole
  roomId?: string
  /** overrides the configured socket URL, when the backend hands one out */
  socketUrl?: string
}

/** What a closed socket means for the screen */
export interface RtsCloseInfo {
  code: number
  /** a reconnect is scheduled */
  willRetry: boolean
  /** the last reconnect attempt failed; only a manual retry reconnects */
  gaveUp: boolean
}

/** The question group (form) the coordinator page shows before launch: creator spec Q2 read API */
export interface LiQuestionGroupDetail {
  groupId: string
  programId?: string
  sessionId?: string
  title: string
  description?: string
  /** ISO date-time */
  createdOn?: string
  questionCount?: number
  questions?: LiQuestion[]
}

/** What the coordinator emits for the host to open (or focus) the stage tab */
export interface LiOpenStage {
  rtsCode: string | null
  /** 'switch': the Stage View side of the header switch; 'qr': Display QR in Stage View */
  reason: 'switch' | 'qr'
}

/** A view-only command between the coordinator and stage tabs of one browser */
export interface LiStageMessage {
  type: 'SHOW_QR' | 'SHOW_LIVE'
  rtsCode: string
}

/** Normal close: done, no reconnect */
export const RTS_CLOSE_NORMAL = 1000
/** Going away (pod restart, LB): reconnect */
export const RTS_CLOSE_GOING_AWAY = 1001
/** Abnormal close (network, LB 300 s cut): reconnect */
export const RTS_CLOSE_ABNORMAL = 1006
/** Pass expired / not valid: reconnect with a new pass */
export const RTS_CLOSE_UNAUTHORIZED = 4401
/** Participant limit reached: "session is full", no reconnect */
export const RTS_CLOSE_FULL = 4429
/** Close codes that stop the connection for good */
export const RTS_STOP_CLOSE_CODES: number[] = [RTS_CLOSE_NORMAL, RTS_CLOSE_FULL]
