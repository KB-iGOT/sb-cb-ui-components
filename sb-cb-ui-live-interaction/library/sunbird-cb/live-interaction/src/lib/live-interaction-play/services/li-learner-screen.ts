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
  state: Pick<LiPlayState, 'connection' | 'connectionProblem' | 'status' | 'push' | 'resultsShown' | 'revealed' | 'myAnswer'>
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
  if (state.revealed) {
    return 'revealed'
  }
  if (state.resultsShown) {
    return 'results'
  }
  if (liHasAnswered(push, input.submission, state.myAnswer)) {
    return 'recorded'
  }
  if (!push.answersOpen) {
    return 'times-up'
  }
  return 'question'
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
      const words = (answer.words || []).map(word => word.trim()).filter(Boolean)
      return words.length >= 1 && words.length <= 3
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
 * The SUBMIT_ANSWER body. The RTS doc names the request and its replies (runtime spec §4.9) but this client has not
 * seen its body: confirm the field names with the backend and change only this function. Option ids are the push's
 * (its own ids, or positions '0', '1', … when it sends only texts).
 */
export function liSubmitAnswerBody(push: LiPush, answer: LiAnswerValue): any {
  const body: any = { pushId: push.pushId }
  if (push.questionId) {
    body.questionId = push.questionId
  }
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

/** SUBMIT_ANSWER_RESULT data → RECORDED or NOT_RECORDED with the reason */
export function liSubmissionResult(data: any): { status: 'RECORDED' | 'NOT_RECORDED', reason?: string } {
  const status = data && typeof data.status === 'string' ? data.status : ''
  if (status === 'RECORDED') {
    return { status: 'RECORDED' }
  }
  const reason = data && (data.reason || data.code)
  return reason ? { status: 'NOT_RECORDED', reason: String(reason) } : { status: 'NOT_RECORDED' }
}

/** a join failure that means "not enrolled in this batch" (403 / NOT_ENROLLED, B3) */
export function liIsNotEnrolled(error: any): boolean {
  if (!error) {
    return false
  }
  if (error.status === 403) {
    return true
  }
  const codes = [
    error.code,
    error.error && error.error.code,
    error.error && error.error.params && error.error.params.err,
    error.error && error.error.error && error.error.error.code,
  ]
  return codes.some(code => code === 'NOT_ENROLLED')
}
