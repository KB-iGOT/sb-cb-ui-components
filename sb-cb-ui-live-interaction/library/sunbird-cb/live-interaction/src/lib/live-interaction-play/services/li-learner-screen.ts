// Pure rules of the learner's Live Interaction (LEARNER_OFFLINE_SESSION_SPEC.md §3.3, §3.4, §5.3), so every state and
// transition is testable without Angular.
import {
  LiAnswerValue,
  LiJoinProblem,
  LiLearnerScreen,
  LiPipView,
  LiSubmission,
} from '../models/li-learner.model'
import { LiPlayQuestion, LiPlayState, LiPush, LiRunStatus } from '../models/li-play.model'
import { liMaxWords } from './rts-adapter'

export interface LiLearnerScreenInput {
  /** a Live Interaction is open (LiLearnerSession.open) */
  open: boolean
  joined: boolean
  /** the host can look the status up before Join (B10) */
  statusLookup: boolean
  /** from the lookup; null until it answers */
  preStatus: LiRunStatus | null
  joinProblem: LiJoinProblem | null
  /** the socket's state (RtsSessionStore) */
  state: Pick<LiPlayState, 'connection' | 'connectionProblem' | 'status' | 'push' | 'resultsShown' | 'resultsFinal' | 'revealed' | 'myAnswer'>
  /** this learner's answer, as LiLearnerSession keeps it */
  submission: LiSubmission | null
}

/** the server's myAnswer statuses that mean "answered" (SESSION_STATE after a reconnect) */
const ANSWERED_STATUSES = ['RECORDED', 'ALREADY_ANSWERED']

/** this learner has an answer on record for the live push */
export function liHasAnswered(push: LiPush | null, submission: LiSubmission | null,
                              myAnswer: LiPlayState['myAnswer']): boolean {
  if (!push) {
    return false
  }
  if (submission && submission.pushId === push.pushId) {
    if (submission.status === 'RECORDED') {
      return true
    }
    if (submission.status === 'NOT_RECORDED' && submission.reason === 'ALREADY_ANSWERED') {
      return true
    }
  }
  return !!myAnswer && ANSWERED_STATUSES.indexOf(String(myAnswer.status)) >= 0
}

/** The stage's screen for the current state (§3.3 table, §5.3 machine) */
export function liLearnerScreen(input: LiLearnerScreenInput): LiLearnerScreen {
  if (!input.open) {
    return 'idle'
  }
  if (input.joinProblem === 'NOT_ENROLLED') {
    return 'not-enrolled'
  }
  const state = input.state
  if (state.connectionProblem === 'FULL') {
    return 'full'
  }
  if (!input.joined) {
    switch (input.preStatus) {
      case 'ENDED':
        return 'ended'
      case 'LIVE':
      case 'PAUSED':
        return 'started'
      case 'WAITING':
        return 'not-started'
      default:
        // no lookup (no B10): Join is offered; with a lookup, it has not answered yet
        return input.statusLookup ? 'connecting' : 'started'
    }
  }
  if (input.joinProblem === 'UNREACHABLE' || state.connectionProblem === 'UNREACHABLE') {
    return 'lost'
  }
  if (state.status === 'ENDED') {
    return 'ended'
  }
  if (state.connection === 'reconnecting') {
    return 'reconnecting'
  }
  if (state.status === null) {
    // joined, no SESSION_STATE yet
    return 'connecting'
  }
  if (state.status === 'WAITING') {
    return 'not-started'
  }
  const push = state.push
  if (!push) {
    return 'waiting'
  }
  const answered = liHasAnswered(push, input.submission, state.myAnswer)
  // results and the reveal wait until this learner has answered or answers close (§5.3): the coordinator may show
  // them while answers are still open, and a learner who has not answered yet keeps the question (L10)
  if (!answered && push.answersOpen) {
    return 'question'
  }
  // the reveal reaches the learner only while the coordinator shows results on learners' devices (R8, R9)
  if (state.revealed && state.resultsShown) {
    return 'revealed'
  }
  // nothing of the room's results shows until the coordinator's Reveal: for a question with a correct answer the
  // results and the answer come together, and an open-ended question's answers come with it (ANSWER_REVEALED); a poll
  // or word cloud has no REVEAL_ANSWER, so its Reveal shows the results again once answers are closed (resultsFinal).
  // Until then the learner stays on "response recorded" / "time's up" and the pill says the coordinator will reveal.
  if (state.resultsShown && state.resultsFinal && !liAwaitsReveal(push)) {
    return 'results'
  }
  return answered ? 'recorded' : 'times-up'
}

/**
 * The coordinator's Reveal sends REVEAL_ANSWER for the push: a single or multiple choice question that is not a poll
 * (its answer key), or an open-ended question (its answers, without names); either reaches learners with
 * ANSWER_REVEALED. A poll or word cloud has no REVEAL_ANSWER: its results reach learners when the coordinator's Reveal
 * shows them again after answers close (resultsFinal).
 */
export function liAwaitsReveal(push: LiPush | null): boolean {
  return !!push && (push.type === 'TEXT' || ((push.type === 'SINGLE' || push.type === 'MULTI') && push.mode !== 'POLL'))
}

/** The PiP's body for a stage screen (§3.4); null: no PiP for it */
export function liPipView(screen: LiLearnerScreen, joined: boolean): LiPipView | null {
  switch (screen) {
    case 'not-started':
      return 'not-started'
    case 'connecting':
      return joined ? 'generic' : 'not-started'
    case 'started':
    case 'waiting':
    case 'results':
    case 'revealed':
      return 'generic'
    case 'question':
      return 'question'
    case 'recorded':
      return 'answered'
    case 'times-up':
      return 'times-up'
    case 'reconnecting':
      return 'reconnecting'
    case 'lost':
      return 'lost'
    case 'ended':
      return 'ended'
    default:
      // idle, not-enrolled, full: nothing to follow
      return null
  }
}

/** The answer form takes input: a question is open, the run is not paused and nothing is being sent */
export function liCanAnswer(screen: LiLearnerScreen, status: LiRunStatus | null, submission: LiSubmission | null,
                            pushId: string | null): boolean {
  if (screen !== 'question' || status === 'PAUSED') {
    return false
  }
  return !(submission && submission.pushId === pushId && submission.status === 'SENDING')
}

/** an answer worth sending for this question: the right field, within its limits */
export function liAnswerValid(question: LiPlayQuestion | null, answer: LiAnswerValue | null): boolean {
  if (!question || !answer) {
    return false
  }
  switch (question.type) {
    case 'SINGLE':
      return !!answer.choice && answer.choice.length === 1
    case 'MULTI':
      return !!answer.choice && answer.choice.length >= 1
    case 'WORD_CLOUD': {
      // one word: no spaces in it or around it
      const words = answer.words || []
      return words.length >= 1 && words.length <= liMaxWords(question) && words.every(word => !!word && !/\s/.test(word))
        && (!question.maxChars || words.every(word => word.length <= (question.maxChars as number)))
    }
    case 'TEXT': {
      const text = (answer.text || '').trim()
      return text.length > 0 && (!question.maxChars || text.length <= question.maxChars)
    }
    default:
      return false
  }
}

/**
 * The SUBMIT_ANSWER data (cb-ext-rts-service RTS-WebSocket-Protocol.md §5.6): pushId plus choice (option ids, not
 * positions), words (one word) or text, by the question's type.
 */
export function liSubmitAnswerBody(push: LiPush, answer: LiAnswerValue): any {
  const body: any = { pushId: push.pushId }
  if (answer.choice) {
    body.choice = answer.choice.slice()
  }
  if (answer.words) {
    body.words = answer.words.map(word => word.trim()).filter(Boolean)
  }
  if (answer.text !== undefined) {
    body.text = answer.text.trim()
  }
  return body
}

/**
 * SUBMIT_ANSWER_RESULT → RECORDED, or NOT_RECORDED with the reason. The protocol (§3.2, §5.6) puts the status on the
 * frame (status: RECORDED / NOT_RECORDED) and the reason in error.code; older shapes kept both in data.
 */
export function liSubmissionResult(frame: any): { status: 'RECORDED' | 'NOT_RECORDED', reason?: string } {
  const data = frame && frame.data && typeof frame.data === 'object' ? frame.data : {}
  const status = frame && typeof frame.status === 'string' && frame.status !== 'OK' ? frame.status
    : typeof data.status === 'string' ? data.status : ''
  if (status === 'RECORDED') {
    return { status: 'RECORDED' }
  }
  const error = (frame && frame.error) || data.error || {}
  const reason = error.code || data.reason || data.code
  return reason ? { status: 'NOT_RECORDED', reason: String(reason) } : { status: 'NOT_RECORDED' }
}

/** the error code of a failed validate / join call, wherever the platform envelope put it */
export function liJoinErrorCode(error: any): string {
  if (!error) {
    return ''
  }
  const codes = [
    error.code,
    error.error && error.error.code,
    error.error && error.error.params && error.error.params.err,
    error.error && error.error.error && error.error.error.code,
  ]
  const code = codes.find(item => typeof item === 'string' && item)
  return code ? String(code) : ''
}

/** a refused join's reason (liJoinRefusal) */
export type LiJoinRefusal = 'NOT_ENROLLED' | 'NOT_LIVE' | 'ENDED' | 'INVALID_CODE' | 'TOO_MANY'

/**
 * What a refused validate / join means for the learner (§1.2): not enrolled (403 RTS_NOT_ENROLLED / RTS_FORBIDDEN),
 * not started yet (409 RTS_SESSION_NOT_LIVE), over (409 RTS_RUN_ENDED / RTS_BATCH_CLOSED), a wrong join code (400
 * RTS_INVALID_CODE) or too many tries (429 RTS_TOO_MANY_REQUESTS); null: a passing problem (5xx, network) worth
 * retrying.
 */
export function liJoinRefusal(error: any): LiJoinRefusal | null {
  const code = liJoinErrorCode(error).replace(/^RTS_/, '')
  if (code === 'INVALID_CODE') {
    return 'INVALID_CODE'
  }
  if (code === 'TOO_MANY_REQUESTS' || (error && error.status === 429)) {
    return 'TOO_MANY'
  }
  if (code === 'NOT_ENROLLED' || code === 'FORBIDDEN') {
    return 'NOT_ENROLLED'
  }
  if (code === 'SESSION_NOT_LIVE') {
    return 'NOT_LIVE'
  }
  if (code === 'RUN_ENDED' || code === 'BATCH_CLOSED') {
    return 'ENDED'
  }
  return error && error.status === 403 ? 'NOT_ENROLLED' : null
}

/** a join failure that means "not enrolled in this batch" */
export function liIsNotEnrolled(error: any): boolean {
  return liJoinRefusal(error) === 'NOT_ENROLLED'
}
