// Run-time (play) models for a Live Interaction: the RTS socket frames and the state the screens read.
// See LIVE_INTERACTION_SCREENS_SPEC.md §4 and LIVE_INTERACTION_RUNTIME_SPEC.md §3.
import { LiOption, LiQuestion, LiQuestionMode, LiQuestionType } from './li-question.model'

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
  /** B22: the person's ID, e.g. "KY-31077" (screens spec D10); a respondent row shows it when present */
  code?: string
  /** a respondent's chosen option ids (ANSWER_RECEIVED / responderGroups, choice questions): the "Who responded" cards */
  choice?: string[]
  /** a respondent's verdict on a graded choice question; null for a poll (or not sent) */
  isCorrect?: boolean | null
  /** a respondent's word cloud words */
  words?: string[]
}

/**
 * The live question as the RTS doc sends it (currentPush / QUESTION_PUSHED / PUSH_QUESTION_RESULT). The pushing
 * coordinator's PUSH_QUESTION_RESULT may carry only pushId and endsAt; the deck takes the question itself from the
 * question group by questionIndex (RtsAdapter).
 */
export interface LiPush {
  pushId: string
  /** 0-based position in the form: B14, or found from questionId (the form's ids, or 'Q<n>') */
  questionIndex?: number
  /** the question's stored id (a UUID); 'Q<n>' (n 1-based) when it has none */
  questionId?: string
  /** absent until known (a bare PUSH_QUESTION_RESULT) */
  type?: LiQuestionType
  mode?: LiQuestionMode
  text?: string
  options?: (LiOption | string)[]
  maxChars?: number
  /** WORD_CLOUD only: words per answer, 1 to 3; absent means 3 */
  maxWords?: number
  /**
   * the form's number of questions, when the push says (the coordinator sends it with PUSH_QUESTION; the RTS server
   * passes it on to learners once it supports it): the learner knows the last question
   */
  questionCount?: number
  /** epoch ms or ISO; null or absent: no time limit */
  endsAt?: number | string | null
  /** the seconds the push or the last resume / timer change asked for; null: no time limit */
  timerSec?: number | null
  answersOpen: boolean
  /** why answers closed: TIMER, COORDINATOR, … */
  closedReason?: string
  [key: string]: any
}

/**
 * A completed question (B14). The server's summary has pushId, questionIndex, closedAt and total; when this client
 * saw the question run, the last results are kept too, so the deck can show them read-only.
 */
export interface LiPushSummary {
  pushId: string
  questionIndex?: number
  questionId?: string
  closedAt?: number | string
  total?: number
  results?: LiResults | null
  textAnswers?: LiTextAnswer[]
  respondents?: LiPerson[]
  revealed?: boolean
  correct?: string[] | null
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
  userId?: string
  name?: string
  /** B20 */
  answeredAt?: number | string
}

/**
 * One question of a run's report (B16). counts and words take the shapes of LiResults; a question the run never
 * pushed is simply missing from the report.
 */
export interface LiReportQuestion {
  /** 0-based position in the form */
  questionIndex: number
  /** the question's id in the Reports APIs (a UUID), when the report came from them */
  questionId?: string
  /** how many responded */
  total: number
  /** graded questions: how many answered correctly; absent when the server does not say */
  correctCount?: number
  /** choice questions: by option position or option id */
  counts?: LiResults['counts']
  /** word cloud: [word, count], heaviest first */
  words?: [string, number][]
  /** open-ended answers; the report shows them without names */
  textAnswers?: LiTextAnswer[]
}

/** A finished run's results, question by question (B16) */
export interface LiReport {
  roomId?: string
  /** the run's title, when the Reports API says it */
  title?: string
  /** epoch ms or ISO */
  launchedAt?: number | string
  /** epoch ms or ISO */
  endedAt?: number | string
  /** how many learners answered at least one question */
  responderCount?: number
  questions: LiReportQuestion[]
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
  /** B8: newest first; joinedAt holds the answer time */
  respondents: LiPerson[]
  /** newest first */
  textAnswers: LiTextAnswer[]
  resultsShown: boolean
  /**
   * RESULTS_SHOWN came again after answers closed, while results were already shown: the coordinator's Reveal for a
   * question without an answer key (REVEAL_ANSWER is GRADED only), so learners see the results only now
   */
  resultsFinal?: boolean
  revealed: boolean
  /** RESULTS_HIDDEN came after ANSWER_REVEALED (until results show or the answer is revealed again) */
  revealHidden?: boolean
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

/**
 * The validate call's result (cb-ext-rts-service §1.1: POST /rtsapi/v1/program/{p}/batch/{b}/session/{s}/groups/{g}/validate
 * {request: {action: LAUNCH | JOIN, view: DECK | STAGE}}): a single-use pass, valid for 60 s, the socket path, the
 * user's role and the run's status.
 */
export interface RtsJoinResult {
  pass: string
  role?: LiRole
  roomId?: string
  /** the room key (§2); roomId in frames */
  roomKey?: string
  /** the socket path the server hands out, e.g. "/rts/ws"; a relative one is on the page's host */
  wsUrl?: string
  /** a full socket URL from a host that builds one; wins over wsUrl */
  socketUrl?: string
  /** WAITING / LIVE / …: the run's status when validated */
  liveStatus?: string
  view?: 'DECK' | 'STAGE'
  expiresIn?: number
  /** validate (coordinator): the batch session's 6-digit join code, shown under the QR */
  rtsCode?: string
  /** validate: the QR as a PNG data URI */
  qrImage?: string
  /** validate: what the QR encodes (the learner's join link) */
  qrData?: string
  /** validate: the form's title */
  title?: string
  /** validate: when it was first launched (ISO) */
  launchedOn?: string
  /** validate: the signed-in user's name */
  userName?: string
  /** validate: a message for the user, e.g. why the run cannot be joined */
  message?: string
}

/** What a closed socket means for the screen */
export interface RtsCloseInfo {
  code: number
  /** a reconnect is scheduled */
  willRetry: boolean
  /** the last reconnect attempt failed; only a manual retry reconnects */
  gaveUp: boolean
  /** the run is over (SESSION_ENDED, or validate refused with RTS_RUN_ENDED / RTS_BATCH_CLOSED): nothing reconnects */
  ended?: boolean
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
  /**
   * The batch session's day, 'YYYY-MM-DD' (or an ISO date-time), from the host: the header shows it in place of
   * Created On, and Launch is offered only on that day
   */
  sessionDate?: string
  /** the session's start time as the batch shows it, e.g. '10:00' */
  sessionStartTime?: string
  /** the session's end time, e.g. '12:00' */
  sessionEndTime?: string
  /** active learners of the batch, from the host: with 0, Launch and Stage View are not shown; unknown when absent */
  batchLearnerCount?: number
  questionCount?: number
  questions?: LiQuestion[]
  /**
   * The run of this form in this batch session, from the read: NOT_STARTED (never launched), LIVE (launched, running)
   * or ENDED (over; LAUNCH and JOIN are refused with RTS_RUN_ENDED)
   */
  liveStatus?: LiGroupLiveStatus | string
  /** ISO date-time the run was launched */
  launchedOn?: string
  /** ISO date-time the run ended */
  endedOn?: string
  /** why it ended, e.g. ENDED_BY_COORDINATOR */
  endReason?: string
}

/** the run status the question group read returns */
export type LiGroupLiveStatus = 'NOT_STARTED' | 'LIVE' | 'ENDED'

/**
 * One question as the play screens show it: from the question group (the coordinator) or from a push. Option ids
 * are the form's ('o1', …), or the position ('0', '1', …) when the push carries only texts.
 */
export interface LiPlayQuestion {
  /** 0-based position in the form */
  index: number
  /** the question's stored id (a UUID); 'Q<n>' (n 1-based) when it has none */
  questionId: string
  type: LiQuestionType
  mode?: LiQuestionMode
  /** rich text (HTML), shown sanitized */
  text: string
  options: LiOption[]
  /** the answer key, when the question is graded and known */
  correctIds: string[]
  maxChars?: number
  /** WORD_CLOUD only: words per answer, 1 to 3; absent means 3 */
  maxWords?: number
  /** SINGLE / MULTI in GRADED mode with an answer key: Reveal Answer applies (R9) */
  graded: boolean
}

/** A question's run state in the deck list */
export type LiQuestionRunStatus = 'completed' | 'showing' | null

/** An open-ended answer as the text-answer cards show it; every field is shown as text */
export interface LiTextAnswerItem {
  text: string
  name?: string | null
  /** display text, e.g. "00:12 ago" */
  at?: string | null
}

/** What the coordinator emits for the host to open (or focus) the stage tab */
export interface LiOpenStage {
  rtsCode: string | null
  /** 'switch': the Stage View side of the header switch; 'qr': Display QR in Stage View */
  reason: 'switch' | 'qr'
}

/** What the stage emits for the host to focus (or open) the coordinator tab */
export interface LiOpenCoordinator {
  rtsCode: string | null
}

/** What the stage shows (screens spec §2.4) */
export type LiStageScreen = 'waiting' | 'qr' | 'live' | 'end'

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
