// The learner side of a Live Interaction (LEARNER_OFFLINE_SESSION_SPEC.md §3.3 – §5): what the stage and the PiP show,
// what the learner sends, and the learner's data source.
import { InjectionToken } from '@angular/core'
import { Observable } from 'rxjs'
import { LiContext, LiRunStatus } from './li-play.model'
import { LiPlayHost } from '../tokens/li-play.tokens'

/**
 * What the learner's stage shows (§3.3). One value at a time; the PAUSED banner is separate (it shows over a
 * question). 'idle': nothing opened; 'connecting': the status lookup or the first connect is under way.
 */
export type LiLearnerScreen =
  | 'idle'
  | 'connecting'
  | 'not-started'
  | 'started'
  | 'waiting'
  | 'question'
  | 'recorded'
  | 'results'
  | 'revealed'
  | 'times-up'
  | 'ended'
  | 'reconnecting'
  | 'lost'
  | 'not-enrolled'
  | 'full'

/** The PiP's body (§3.4, states 1–7) plus the 5-second "Session ended" */
export type LiPipView =
  | 'generic'
  | 'not-started'
  | 'question'
  | 'answered'
  | 'times-up'
  | 'reconnecting'
  | 'lost'
  | 'ended'

/** The learner's answer to the live question. Only the field of the question's type is set. */
export interface LiAnswerValue {
  /** SINGLE (one) / MULTI (one or more): option ids as the push gives them */
  choice?: string[]
  /** WORD_CLOUD: one word, no spaces */
  words?: string[]
  /** TEXT */
  text?: string
}

/** SENDING until SUBMIT_ANSWER_RESULT; then RECORDED, or NOT_RECORDED with the server's reason */
export type LiSubmissionStatus = 'SENDING' | 'RECORDED' | 'NOT_RECORDED'

/** This learner's answer to one push, kept by LiLearnerSession (so it survives a reconnect without B11) */
export interface LiSubmission {
  pushId: string
  status: LiSubmissionStatus
  /** NOT_RECORDED: ALREADY_ANSWERED, ANSWERS_STOPPED, PAUSED, NOT_CURRENT_QUESTION, TIMEOUT, … */
  reason?: string
  answer: LiAnswerValue
}

/** Why the learner could not get in, beyond what the socket reports */
export type LiJoinProblem = 'NOT_ENROLLED' | 'UNREACHABLE'

/** a Join refused for its code: a wrong code (400 RTS_INVALID_CODE), or too many tries (429) */
export type LiJoinCodeProblem = 'INVALID_CODE' | 'TOO_MANY' | 'NOT_LIVE'

/** The PiP's Expand: which Live Interaction, and where the host said to return to (e.g. the player URL) */
export interface LiExpandRequest {
  context: LiContext
  /** what the host passed to open(); null when it passed nothing */
  returnTo: any
}

/** The program card on "Waiting for the session to start" (learner Figma 02): what the host knows of the program */
export interface LiProgramInfo {
  /** e.g. "Blended Program" */
  category?: string
  title?: string
  /** the session's facilitator */
  facilitator?: string
}

/**
 * The offline session's day against the server's date: today offers Join, upcoming shows Join greyed out, past shows
 * Session over. Null (no date) leaves Join as it was.
 */
export type LiSessionDay = 'today' | 'upcoming' | 'past'

/** What open() did: a new context, the one already open, or refused because another one is joined */
export type LiOpenResult = 'opened' | 'same' | 'busy'

/**
 * The learner portal's data source. Only what a learner needs: the join code (B1), the join pass (B2), and the run's
 * status without joining (B10). Without getStatus the stage cannot tell Not started from Started before Join, so it
 * offers Join, and shows Not started after joining if the coordinator has not begun.
 */
export interface LiLearnerHost extends Pick<LiPlayHost, 'getRtsCode' | 'join'> {
  getStatus?(ctx: LiContext): Observable<LiRunStatus>
}

export const LI_LEARNER_HOST = new InjectionToken<LiLearnerHost>('LI_LEARNER_HOST')
