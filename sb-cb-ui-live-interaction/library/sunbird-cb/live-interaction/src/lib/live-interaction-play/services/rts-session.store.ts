import { Injectable, OnDestroy, Optional, computed, signal } from '@angular/core'
import { Observable, Subject, Subscription } from 'rxjs'
import {
  LiConnectionState,
  LiPerson,
  LiPlayError,
  LiPlayState,
  LiPush,
  LiPushSummary,
  LiResults,
  LiRunStatus,
  LiTextAnswer,
  RTS_CLOSE_FULL,
  RtsCloseInfo,
  RtsFrame,
} from '../models/li-play.model'
import { LiClock, liToMillis } from './li-clock'
import { liPushFrom, liPushIndex, liQuestionIndexFromId, liResultsFrom, liTextAnswerFrom } from './rts-adapter'
import { RtsConnection, isRtsErrorFrame, rtsFrameError } from './rts-connection'

export const LI_PLAY_INITIAL_STATE: LiPlayState = {
  connection: 'idle',
  connectionProblem: null,
  role: null,
  status: null,
  roomId: null,
  connected: 0,
  participants: [],
  push: null,
  pushes: [],
  results: null,
  responded: 0,
  respondents: [],
  textAnswers: [],
  resultsShown: false,
  resultsFinal: false,
  revealed: false,
  revealHidden: false,
  correct: null,
  myAnswer: null,
  error: null,
}

const RUN_STATUSES: LiRunStatus[] = ['WAITING', 'LIVE', 'PAUSED', 'ENDED']

function runStatus(value: any): LiRunStatus | null {
  return RUN_STATUSES.indexOf(value) >= 0 ? value : null
}

function isCount(value: any): value is number {
  return typeof value === 'number' && isFinite(value) && value >= 0
}

/** A participant from SESSION_STATE.participants[] or PARTICIPANT_JOINED; null without a userId */
export function liPersonFrom(raw: any, connectedByDefault = true): LiPerson | null {
  if (!raw || (raw.userId === undefined && raw.id === undefined)) {
    return null
  }
  const person: LiPerson = {
    userId: String(raw.userId !== undefined ? raw.userId : raw.id),
    name: typeof raw.name === 'string' ? raw.name : '',
    connected: typeof raw.connected === 'boolean' ? raw.connected : connectedByDefault,
  }
  if (raw.avatarUrl) {
    person.avatarUrl = String(raw.avatarUrl)
  }
  if (raw.designation) {
    person.designation = String(raw.designation)
  }
  if (raw.joinedAt !== undefined && raw.joinedAt !== null && raw.joinedAt !== '') {
    person.joinedAt = raw.joinedAt
  }
  // a respondent's answer (ANSWER_RECEIVED, currentPush.responderGroups / responders): kept only in the protocol's shapes
  if (Array.isArray(raw.choice)) {
    person.choice = raw.choice.filter(isIdLike).map(String)
  }
  if (typeof raw.isCorrect === 'boolean' || raw.isCorrect === null) {
    person.isCorrect = raw.isCorrect
  }
  if (Array.isArray(raw.words)) {
    person.words = raw.words.filter((word: any) => typeof word === 'string' && word.trim() !== '').map((word: string) => word.trim())
  }
  return person
}

function isIdLike(value: any): boolean {
  return (typeof value === 'string' && value !== '') || (typeof value === 'number' && isFinite(value))
}

/** newest first when every row has a join time (B9); otherwise the server's order */
function newestFirst(people: LiPerson[]): LiPerson[] {
  if (!people.length || people.some(person => liToMillis(person.joinedAt) === null)) {
    return people
  }
  return people
    .map((person, index) => ({ person, index, at: liToMillis(person.joinedAt) as number }))
    .sort((a, b) => (b.at - a.at) || (a.index - b.index))
    .map(item => item.person)
}

function connectedCount(people: LiPerson[]): number {
  return people.filter(person => person.connected).length
}

/** when a respondent answered: answeredOn (the server's ANSWER_RECEIVED and currentPush.responders), or older shapes */
function answeredTime(raw: any): any {
  if (!raw) {
    return undefined
  }
  if (raw.answeredOn !== undefined && raw.answeredOn !== null) {
    return raw.answeredOn
  }
  return raw.answeredAt !== undefined ? raw.answeredAt : raw.joinedAt
}

/** respondents (B8) from a list; joinedAt holds the answer time */
function respondentsFrom(list: any): LiPerson[] {
  return (Array.isArray(list) ? list : [])
    .map((raw: any) => liPersonFrom({ ...raw, joinedAt: answeredTime(raw) }))
    .filter((person: LiPerson | null): person is LiPerson => !!person)
}

/**
 * respondents from currentPush.responderGroups (one group per option, each oldest first): one entry per user, newest
 * first, with the options of every group they are in merged into `choice`
 */
function respondentsFromGroups(groups: any[]): LiPerson[] {
  const people: LiPerson[] = []
  const byUser: { [userId: string]: LiPerson } = {}
  groups.forEach((group: any) => {
    const optionId = group && isIdLike(group.optionId) ? String(group.optionId) : null
    respondentsFrom(group && group.respondents).forEach(person => {
      const seen = byUser[person.userId]
      // the person's own choice (if any) and this group's option, de-duplicated
      const choice = (person.choice || []).slice()
      if (optionId !== null && choice.indexOf(optionId) < 0) {
        choice.push(optionId)
      }
      if (!seen) {
        const entry: LiPerson = { ...person }
        if (choice.length) {
          entry.choice = choice.slice()
        }
        byUser[person.userId] = entry
        people.push(entry)
        return
      }
      const merged = (seen.choice || []).slice()
      choice.forEach(id => {
        if (merged.indexOf(id) < 0) {
          merged.push(id)
        }
      })
      if (merged.length) {
        seen.choice = merged
      }
      if (seen.isCorrect === undefined && person.isCorrect !== undefined) {
        seen.isCorrect = person.isCorrect
      }
      if (!seen.words && person.words) {
        seen.words = person.words
      }
    })
  })
  return newestFirst(people.reverse())
}

/** the live question's respondents on a SESSION_STATE, newest first: responderGroups, else responders / respondents */
function respondentsOfPush(push: LiPush): LiPerson[] {
  if (Array.isArray(push.responderGroups) && push.responderGroups.length) {
    return respondentsFromGroups(push.responderGroups)
  }
  // the server sends them oldest first; ANSWER_RECEIVED adds them newest first
  return respondentsFrom(Array.isArray(push.responders) ? push.responders : push.respondents).reverse()
}

function textAnswersFrom(list: any): LiTextAnswer[] {
  return (Array.isArray(list) ? list : [])
    .map(liTextAnswerFrom)
    .filter((answer: LiTextAnswer | null): answer is LiTextAnswer => !!answer)
}

/** a completed question from SESSION_STATE.pushes[] (B14); null without a pushId */
function pushSummaryFrom(raw: any): LiPushSummary | null {
  if (!raw || raw.pushId === undefined || raw.pushId === null) {
    return null
  }
  const summary: LiPushSummary = { ...raw, pushId: String(raw.pushId) }
  if (!isCount(summary.questionIndex)) {
    const index = liQuestionIndexFromId(summary.questionId)
    if (index === null) {
      delete summary.questionIndex
    } else {
      summary.questionIndex = index
    }
  }
  return summary
}

/** the answer key as strings (option ids, or positions until the adapter lines them up with the options) */
function correctFrom(value: any): string[] | null {
  return Array.isArray(value) ? value.map(item => String(item)) : null
}

/** the answer key a frame carries: the protocol's correctOptionIds (§5.4, §6.1), or correct from older shapes */
function keyFrom(data: any): string[] | null {
  if (!data) {
    return null
  }
  return correctFrom(data.correctOptionIds) || correctFrom(data.correct)
}

/** SESSION_STATE.currentPush says it was revealed: answerRevealed (§6.1), or revealed from older shapes */
function revealedFrom(push: any): boolean {
  if (!push) {
    return false
  }
  if (typeof push.answerRevealed === 'boolean') {
    return push.answerRevealed
  }
  return typeof push.revealed === 'boolean' ? push.revealed : !!keyFrom(push)
}

/**
 * SESSION_STATE.questions (§6.1, coordinators only): each question asked in the room with the results of its latest
 * push, sent whether or not they were shown; null when the list has no results for this pushId
 */
function askedResults(questions: any, pushId: string): LiResults | null {
  const asked = (Array.isArray(questions) ? questions : []).find((item: any) => item
    && String(item.lastPushId !== undefined && item.lastPushId !== null ? item.lastPushId : item.pushId) === pushId)
  return asked && asked.results ? liResultsFrom(asked.results) : null
}

/**
 * The live push's results after SESSION_STATE: currentPush.results (sent only once shown), else the room's question
 * list, else what this client already had for the same push (a reconnect after ANSWERS_STOPPED must not zero the bars)
 */
function sessionResults(state: LiPlayState, data: any, push: LiPush | null, roomId: string | null): LiResults | null {
  if (!push) {
    return null
  }
  const own = push.results ? liResultsFrom(push.results) : null
  if (own) {
    return own
  }
  const asked = askedResults(data.questions, push.pushId)
  if (asked) {
    return asked
  }
  const same = !!roomId && roomId === state.roomId && !!state.push && state.push.pushId === push.pushId
  return same ? state.results : null
}

/** SESSION_STATE: the whole state is replaced; only the connection fields are kept */
function fromSessionState(state: LiPlayState, frame: RtsFrame): LiPlayState {
  const data = frame.data || {}
  const participants = newestFirst((Array.isArray(data.participants) ? data.participants : [])
    .map((raw: any) => liPersonFrom(raw))
    .filter((person: LiPerson | null): person is LiPerson => !!person))
  const push = data.currentPush ? liPushFrom(data.currentPush) : null
  const roomId = frame.roomId || data.roomId || null
  let pushes: LiPushSummary[]
  if (Array.isArray(data.pushes)) {
    // B14: the server's list of completed questions; what this client saw of each is kept
    pushes = data.pushes
      .map(pushSummaryFrom)
      .filter((summary: LiPushSummary | null): summary is LiPushSummary => !!summary)
      .map((summary: LiPushSummary) => {
        const seen = state.pushes.find(item => item.pushId === summary.pushId)
        return seen && roomId === state.roomId ? { ...seen, ...summary } : summary
      })
  } else {
    // without B14 only this client remembers them (across a reconnect, or a refresh through the run memory)
    pushes = roomId && roomId === state.roomId ? state.pushes : []
    if (Array.isArray(data.pushedQuestionIds)) {
      // the server's set of questions pushed in the room (rts:{rk}:qids): those this client did not see are completed
      const seen = pushes
      const extra = data.pushedQuestionIds
        .map((id: any) => String(id))
        .filter((id: string) => !seen.some(item => item.questionId === id))
        .map((id: string) => pushSummaryFrom({ pushId: `qid:${id}`, questionId: id }))
        .filter((summary: LiPushSummary | null): summary is LiPushSummary => !!summary)
      pushes = [...pushes, ...extra]
    }
  }
  // the question that was live before the drop closed meanwhile: it is completed, not startable again
  const previous = state.push
  if (previous && roomId && roomId === state.roomId && (!push || push.pushId !== previous.pushId)
    && !pushes.some(item => item.pushId === previous.pushId)) {
    pushes = [...pushes, summaryOf(state)]
  }
  // a completed question this client has no results for (a refresh): the room's question list has them
  pushes = pushes.map(item => {
    if (item.results) {
      return item
    }
    const asked = askedResults(data.questions, item.pushId)
    return asked ? { ...item, results: asked } : item
  })
  if (push) {
    // the live one is not completed, nor is its entry in the server's question-id list
    pushes = pushes.filter(item => item.pushId !== push.pushId
      && !(item.pushId.indexOf('qid:') === 0 && item.questionId === push.questionId))
  }
  return {
    ...LI_PLAY_INITIAL_STATE,
    connection: state.connection,
    connectionProblem: state.connectionProblem,
    role: data.role || state.role,
    status: runStatus(data.status),
    roomId,
    connected: isCount(data.connected) ? data.connected : connectedCount(participants),
    participants,
    push,
    pushes,
    results: sessionResults(state, data, push, roomId),
    responded: push && isCount(push.answered) ? push.answered : 0,
    // newest first, as ANSWER_RECEIVED adds them
    respondents: push ? respondentsOfPush(push) : [],
    // coordinators get textAnswers (with names); learners get the anonymous answers once revealed
    textAnswers: push ? textAnswersFrom(Array.isArray(push.textAnswers) ? push.textAnswers : push.answers).reverse() : [],
    resultsShown: !!(push && push.resultsShown),
    // a rejoin cannot tell the toggle from the Reveal: results shown with answers closed count as revealed
    resultsFinal: !!(push && push.resultsShown && push.answersOpen === false),
    revealed: revealedFrom(push),
    // revealed, then hidden again (Reveal → Hide): the verdict view stays off after a refresh
    revealHidden: revealedFrom(push) && !(push && push.resultsShown),
    correct: push ? keyFrom(push) : null,
    myAnswer: data.myAnswer || null,
  }
}

/** what is left of the live question once it closes: its last results, for the deck's read-only view */
function summaryOf(state: LiPlayState, closedAt?: number | string): LiPushSummary {
  const push = state.push as LiPush
  const summary: LiPushSummary = {
    pushId: push.pushId,
    total: state.results && isCount(state.results.total) ? Math.max(state.results.total, state.responded) : state.responded,
    results: state.results,
    textAnswers: state.textAnswers,
    respondents: state.respondents,
    revealed: state.revealed,
    correct: state.revealed ? state.correct : null,
  }
  const index = liPushIndex(push)
  if (index !== null) {
    summary.questionIndex = index
  }
  if (push.questionId) {
    summary.questionId = push.questionId
  }
  if (closedAt !== undefined) {
    summary.closedAt = closedAt
  }
  return summary
}

/**
 * QUESTION_PUSHED / PUSH_QUESTION_RESULT: the new live question. A new pushId clears the results and moves the
 * previous push to pushes; the same pushId again (the reply and the event both arrive) only adds what is new.
 */
function questionPushed(state: LiPlayState, frame: RtsFrame): LiPlayState {
  const incoming = liPushFrom(frame.data)
  if (!incoming) {
    return state
  }
  if (state.push && state.push.pushId === incoming.pushId) {
    return { ...state, push: { ...state.push, ...incoming } }
  }
  const pushes = state.push
    ? [...state.pushes.filter(item => item.pushId !== (state.push as LiPush).pushId), summaryOf(state, frame.ts)]
    : state.pushes
  return {
    ...state,
    push: incoming,
    pushes: pushes.filter(item => item.pushId !== incoming.pushId),
    results: null,
    responded: 0,
    respondents: [],
    textAnswers: [],
    revealed: false,
    revealHidden: false,
    resultsShown: false,
    resultsFinal: false,
    correct: null,
    myAnswer: null,
  }
}

/** an event for the live question: no pushId (as some RTS events have none), or the live one's */
function forLivePush(state: LiPlayState, data: any): boolean {
  if (!state.push) {
    return false
  }
  return !data || data.pushId === undefined || data.pushId === null || String(data.pushId) === state.push.pushId
}

function withPush(state: LiPlayState, data: any, change: Partial<LiPush>): LiPlayState {
  return forLivePush(state, data) ? { ...state, push: { ...(state.push as LiPush), ...change } } : state
}

/** endsAt from a frame: a time, or null for no limit; undefined when the frame does not say */
function endsAtFrom(data: any): number | string | null | undefined {
  if (!data || !('endsAt' in data)) {
    return undefined
  }
  return data.endsAt === '' ? null : data.endsAt
}

function answersStopped(state: LiPlayState, data: any): LiPlayState {
  return withPush(state, data, { answersOpen: false, closedReason: data && data.reason ? String(data.reason) : undefined })
}

/**
 * Answers open again. The server drops null fields, so a resume without endsAt has no deadline (protocol §5.3: a
 * positive timerSec sets endsAt, otherwise it is absent/null) and the old countdown must stop.
 */
function answersResumed(state: LiPlayState, data: any): LiPlayState {
  const endsAt = endsAtFrom(data)
  const change: Partial<LiPush> = { answersOpen: true, closedReason: undefined, endsAt: endsAt === undefined ? null : endsAt }
  if (data && 'timerSec' in data) {
    change.timerSec = data.timerSec
  }
  const next = withPush(state, data, change)
  // answers open again: a Reveal of the results must come again
  return next !== state ? { ...next, resultsFinal: false } : next
}

function timerUpdated(state: LiPlayState, data: any): LiPlayState {
  const endsAt = endsAtFrom(data)
  const change: Partial<LiPush> = { endsAt: endsAt === undefined ? null : endsAt }
  if (data && 'timerSec' in data) {
    change.timerSec = data.timerSec
  }
  return withPush(state, data, change)
}

function liveResults(state: LiPlayState, data: any, shown?: boolean): LiPlayState {
  if (!forLivePush(state, data)) {
    return state
  }
  const results = liResultsFrom(data)
  const next: LiPlayState = { ...state, results: results || state.results }
  // open-ended: any answers listed with the results (oldest first); the server sends learners theirs on ANSWER_REVEALED
  const items = data && (Array.isArray(data.items) ? data.items : data.results && data.results.items)
  if (Array.isArray(items)) {
    next.textAnswers = textAnswersFrom(items).reverse()
  }
  if (shown !== undefined) {
    // shown again once answers are closed: the coordinator's Reveal (see LiPlayState.resultsFinal)
    next.resultsFinal = !!state.resultsFinal
      || (shown && state.resultsShown && !!state.push && !state.push.answersOpen)
    next.resultsShown = shown
    if (shown) {
      next.revealHidden = false
    }
  }
  if (results && isCount(results.total) && results.total > next.responded) {
    next.responded = results.total
  }
  return next
}

function answerRevealed(state: LiPlayState, data: any): LiPlayState {
  if (!forLivePush(state, data)) {
    return state
  }
  const next: LiPlayState = { ...state, revealed: true, revealHidden: false, correct: keyFrom(data) || state.correct }
  // open-ended: the answers arrive on the reveal, oldest first and without names; the coordinator keeps its named list
  if (data && Array.isArray(data.answers) && !(state.role === 'COORDINATOR' && state.textAnswers.length)) {
    next.textAnswers = textAnswersFrom(data.answers).reverse()
  }
  return next
}

/** LIVE_TEXT_ANSWERS: the items arrive oldest first; the list keeps the newest first */
function liveTextAnswers(state: LiPlayState, data: any): LiPlayState {
  if (!forLivePush(state, data)) {
    return state
  }
  const items = textAnswersFrom(data && data.items).reverse()
  return items.length ? { ...state, textAnswers: [...items, ...state.textAnswers] } : state
}

/** ANSWER_RECEIVED (B8): the respondent goes to the top, once */
function answerReceived(state: LiPlayState, data: any): LiPlayState {
  if (!forLivePush(state, data)) {
    return state
  }
  const person = respondentsFrom([data])[0]
  if (!person) {
    return state
  }
  const respondents = [person, ...state.respondents.filter(item => item.userId !== person.userId)]
  return { ...state, respondents, responded: Math.max(state.responded, respondents.length) }
}

function liveStats(state: LiPlayState, data: any): LiPlayState {
  const next = { ...state, connected: isCount(data.connected) ? data.connected : state.connected }
  if (isCount(data.answered) && (!data.pushId || forLivePush(state, data))) {
    next.responded = data.answered
  }
  return next
}

function sessionEnded(state: LiPlayState): LiPlayState {
  return {
    ...state,
    status: 'ENDED',
    push: state.push ? { ...state.push, answersOpen: false } : null,
  }
}

function participantJoined(state: LiPlayState, data: any): LiPlayState {
  const person = liPersonFrom({ ...data, connected: true })
  if (!person) {
    return state
  }
  const others = state.participants.filter(item => item.userId !== person.userId)
  const participants = [person, ...others]
  return {
    ...state,
    participants,
    connected: isCount(data.connected) ? data.connected : connectedCount(participants),
  }
}

function participantLeft(state: LiPlayState, data: any): LiPlayState {
  const rawId = data ? (data.userId !== undefined ? data.userId : data.id) : undefined
  const userId = rawId !== undefined && rawId !== null ? String(rawId) : null
  if (userId === null || !state.participants.some(item => item.userId === userId)) {
    // not someone we listed: ignored
    return state
  }
  const participants = state.participants.map(item => item.userId === userId ? { ...item, connected: false } : item)
  return {
    ...state,
    participants,
    connected: isCount(data.connected) ? data.connected : connectedCount(participants),
  }
}

/** One RTS event applied to the state (screens spec §4.3). Unknown events leave it as it is. */
export function liPlayReducer(state: LiPlayState, frame: RtsFrame): LiPlayState {
  const data = frame.data || {}
  switch (frame.event) {
    case 'SESSION_STATE':
      return fromSessionState(state, frame)
    case 'START_SESSION_RESULT':
      return isRtsErrorFrame(frame) ? state : { ...state, status: runStatus(data.status) || 'LIVE' }
    case 'SESSION_STARTED':
      return { ...state, status: 'LIVE' }
    case 'PARTICIPANT_JOINED':
      return participantJoined(state, data)
    case 'PARTICIPANT_LEFT':
      return participantLeft(state, data)
    case 'LIVE_STATS':
      return liveStats(state, data)
    case 'QUESTION_PUSHED':
      return questionPushed(state, frame)
    case 'PUSH_QUESTION_RESULT':
      return isRtsErrorFrame(frame) ? state : questionPushed(state, frame)
    case 'ANSWERS_STOPPED':
      return answersStopped(state, data)
    case 'ANSWERS_RESUMED':
      return answersResumed(state, data)
    case 'TIMER_UPDATED':
      return timerUpdated(state, data)
    case 'LIVE_RESULTS':
      return liveResults(state, data)
    case 'RESULTS_SHOWN':
      return liveResults(state, data, true)
    case 'RESULTS_HIDDEN':
      return forLivePush(state, data)
        ? { ...state, resultsShown: false, resultsFinal: false, revealHidden: !!state.revealed }
        : state
    case 'ANSWER_REVEALED':
      return answerRevealed(state, data)
    case 'LIVE_TEXT_ANSWERS':
      return liveTextAnswers(state, data)
    case 'ANSWER_RECEIVED':
      return answerReceived(state, data)
    case 'COORDINATOR_AWAY':
      return state.status === 'LIVE' ? { ...state, status: 'PAUSED' } : state
    case 'COORDINATOR_BACK':
      return state.status === 'PAUSED' ? { ...state, status: 'LIVE' } : state
    case 'SESSION_ENDED':
      return sessionEnded(state)
    case 'END_SESSION_RESULT':
      return isRtsErrorFrame(frame) ? state : sessionEnded(state)
    case 'ERROR':
      return { ...state, error: rtsFrameError(frame) }
    default:
      return state
  }
}

/**
 * The play state of one container (screens spec §4.3), as signals. The screens read only this. Provided by the
 * container, never at root.
 */
@Injectable()
export class RtsSessionStore implements OnDestroy {
  private readonly stateSignal = signal<LiPlayState>(LI_PLAY_INITIAL_STATE)
  private readonly errorsSubject = new Subject<LiPlayError>()
  private readonly attemptSignal = signal(0)
  /** the form's question ids in order, when the container has the form (bindQuestionIds) */
  private readonly formIdsSource = signal<() => string[]>(() => [])
  private sub: Subscription | null = null

  readonly state = this.stateSignal.asReadonly()
  /** the reconnect attempt under way (1, 2, …) since the socket dropped; 0 while connected */
  readonly reconnectAttempt = this.attemptSignal.asReadonly()
  readonly connection = computed(() => this.state().connection)
  readonly connectionProblem = computed(() => this.state().connectionProblem)
  readonly role = computed(() => this.state().role)
  readonly status = computed(() => this.state().status)
  readonly connected = computed(() => this.state().connected)
  readonly participants = computed(() => this.state().participants)
  readonly error = computed(() => this.state().error)
  /** launched and not ended */
  readonly isRunning = computed(() => this.status() === 'LIVE' || this.status() === 'PAUSED')

  // Question Deck
  /** the live (or last) question, null before the first push */
  readonly push = computed(() => this.state().push)
  /** the form's question ids in order (stored ids, else 'Q<n>'); empty without the form */
  readonly formQuestionIds = computed(() => this.formIdsSource()())
  /** the live question's 0-based position in the form, when known */
  readonly pushIndex = computed(() => liPushIndex(this.push(), this.formQuestionIds()))
  readonly pushes = computed(() => this.state().pushes)
  readonly answersOpen = computed(() => {
    const push = this.push()
    return !!push && push.answersOpen && this.isRunning()
  })
  readonly results = computed(() => this.state().results)
  readonly responded = computed(() => this.state().responded)
  readonly respondents = computed(() => this.state().respondents)
  readonly textAnswers = computed(() => this.state().textAnswers)
  readonly resultsShown = computed(() => this.state().resultsShown)
  readonly revealed = computed(() => this.state().revealed)
  /** RESULTS_HIDDEN came after the reveal: the coordinator's panel goes back from correct / incorrect to the options */
  readonly revealHidden = computed(() => !!this.state().revealHidden)
  readonly resultsFinal = computed(() => !!this.state().resultsFinal)
  readonly correct = computed(() => this.state().correct)
  /** the positions of the completed questions (B14 pushes[], or what this client saw) */
  readonly completedIndexes = computed(() => {
    const indexes: number[] = []
    this.pushes().forEach(summary => {
      const index = isCount(summary.questionIndex) ? summary.questionIndex : liQuestionIndexFromId(summary.questionId, this.formQuestionIds())
      if (index !== null && index !== undefined && indexes.indexOf(index) < 0) {
        indexes.push(index)
      }
    })
    if (this.status() === 'ENDED' && this.pushIndex() !== null && indexes.indexOf(this.pushIndex() as number) < 0) {
      indexes.push(this.pushIndex() as number)
    }
    return indexes
  })

  /** an ERROR event that is not the reply to a request (a request's caller reports its own failure) */
  readonly errors$: Observable<LiPlayError> = this.errorsSubject.asObservable()

  constructor(@Optional() private readonly clock: LiClock | null) { }

  /** follow a connection; the previous one is let go */
  attach(connection: RtsConnection): void {
    this.detach()
    const sub = new Subscription()
    sub.add(connection.state$.subscribe(value => this.setConnection(value)))
    sub.add(connection.closed$.subscribe(info => this.onClosed(info)))
    sub.add(connection.events$.subscribe(frame => this.apply(frame)))
    this.sub = sub
  }

  /**
   * The container that has the form (coordinator, stage): its question ids in order, so a question id the server
   * sends (a UUID) gives the question's position. Read lazily, so a later form is seen too.
   */
  bindQuestionIds(source: () => string[]): void {
    this.formIdsSource.set(source)
  }

  detach(): void {
    if (this.sub) {
      this.sub.unsubscribe()
      this.sub = null
    }
  }

  apply(frame: RtsFrame): void {
    if (this.clock && frame.ts !== undefined) {
      this.clock.update(frame.ts)
    }
    this.stateSignal.update(state => liPlayReducer(state, frame))
    if (frame.event === 'ERROR' && !frame.requestId) {
      this.errorsSubject.next(rtsFrameError(frame))
    }
  }

  setConnection(connection: LiConnectionState): void {
    if (connection === 'open') {
      this.attemptSignal.set(0)
    }
    this.stateSignal.update(state => ({
      ...state,
      connection,
      connectionProblem: connection === 'open' || connection === 'connecting' ? null : state.connectionProblem,
    }))
  }

  onClosed(info: RtsCloseInfo): void {
    if (info.ended) {
      // the run is over: the end screen, not a connection problem
      this.stateSignal.update(state => ({ ...sessionEnded(state), connectionProblem: null }))
      return
    }
    let problem = this.state().connectionProblem
    if (info.gaveUp) {
      problem = 'UNREACHABLE'
    } else if (info.code === RTS_CLOSE_FULL) {
      problem = 'FULL'
    } else if (info.willRetry) {
      problem = null
    }
    if (info.willRetry) {
      this.attemptSignal.update(attempt => attempt + 1)
    }
    this.stateSignal.update(state => ({ ...state, connectionProblem: problem }))
  }

  /**
   * The pushing socket knows what it sent: fill in what PUSH_QUESTION_RESULT leaves out (questionId, the question)
   * on the live push with this pushId. What the server sent wins.
   */
  /**
   * Before the first SESSION_STATE (a page refresh): the completed questions this tab remembers of the room. The next
   * SESSION_STATE for that roomId keeps them, as it does across a reconnect; another room drops them.
   */
  restorePushes(roomId: string | null, pushes: LiPushSummary[]): void {
    if (!roomId || !pushes.length) {
      return
    }
    this.stateSignal.update(state => state.roomId ? state : { ...state, roomId, pushes: pushes.slice() })
  }

  annotatePush(pushId: string, fields: Partial<LiPush>): void {
    this.stateSignal.update(state => {
      if (!state.push || state.push.pushId !== pushId) {
        return state
      }
      const merged: LiPush = { ...fields, ...state.push } as LiPush
      if (!isCount(merged.questionIndex)) {
        const index = liQuestionIndexFromId(merged.questionId, this.formQuestionIds())
        if (index !== null) {
          merged.questionIndex = index
        }
      }
      return { ...state, push: merged }
    })
  }

  /**
   * The live push's timer is now what this socket asked for (RESUME_ANSWERS / UPDATE_TIMER succeeded); null is no
   * limit, which also drops the deadline at once (the countdown and the timer's STOP_ANSWERS stop). Unlike
   * annotatePush, it overwrites.
   */
  setPushTimer(pushId: string, timerSec: number | null): void {
    this.stateSignal.update(state => state.push && state.push.pushId === pushId
      ? { ...state, push: timerSec === null ? { ...state.push, timerSec, endsAt: null } : { ...state.push, timerSec } }
      : state)
  }

  /** back to the initial state, e.g. before following another room */
  reset(): void {
    this.stateSignal.set(LI_PLAY_INITIAL_STATE)
    this.attemptSignal.set(0)
  }

  /** a request's own error, e.g. for a toast; kept until the next one */
  setError(error: LiPlayError | null): void {
    this.stateSignal.update(state => ({ ...state, error }))
  }

  ngOnDestroy(): void {
    this.detach()
    this.errorsSubject.complete()
  }
}
