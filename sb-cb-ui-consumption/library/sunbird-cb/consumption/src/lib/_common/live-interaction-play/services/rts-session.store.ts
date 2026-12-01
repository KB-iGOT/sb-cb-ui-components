import { Injectable, OnDestroy, Optional, computed, signal } from '@angular/core'
import { Observable, Subject, Subscription } from 'rxjs'
import {
  LiConnectionState,
  LiPerson,
  LiPlayError,
  LiPlayState,
  LiRunStatus,
  RTS_CLOSE_FULL,
  RtsCloseInfo,
  RtsFrame,
} from '../models/li-play.model'
import { LiClock, liToMillis } from './li-clock'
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
  revealed: false,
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
  return person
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

/** SESSION_STATE: the whole state is replaced; only the connection fields are kept */
function fromSessionState(state: LiPlayState, frame: RtsFrame): LiPlayState {
  const data = frame.data || {}
  const participants = newestFirst((Array.isArray(data.participants) ? data.participants : [])
    .map((raw: any) => liPersonFrom(raw))
    .filter((person: LiPerson | null): person is LiPerson => !!person))
  const push = data.currentPush || null
  return {
    ...LI_PLAY_INITIAL_STATE,
    connection: state.connection,
    connectionProblem: state.connectionProblem,
    role: data.role || state.role,
    status: runStatus(data.status),
    roomId: frame.roomId || data.roomId || null,
    connected: isCount(data.connected) ? data.connected : connectedCount(participants),
    participants,
    push,
    pushes: Array.isArray(data.pushes) ? data.pushes : [],
    results: push && push.results ? push.results : null,
    responded: push && isCount(push.answered) ? push.answered : 0,
    respondents: push && Array.isArray(push.respondents) ? push.respondents : [],
    textAnswers: push && Array.isArray(push.textAnswers) ? push.textAnswers : [],
    resultsShown: !!(push && push.resultsShown),
    revealed: !!(push && (push.revealed || push.correct)),
    correct: push && Array.isArray(push.correct) ? push.correct : null,
    myAnswer: data.myAnswer || null,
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
      return {
        ...state,
        connected: isCount(data.connected) ? data.connected : state.connected,
        responded: isCount(data.answered) ? data.answered : state.responded,
      }
    case 'COORDINATOR_AWAY':
      return state.status === 'LIVE' ? { ...state, status: 'PAUSED' } : state
    case 'COORDINATOR_BACK':
      return state.status === 'PAUSED' ? { ...state, status: 'LIVE' } : state
    case 'SESSION_ENDED':
      return { ...state, status: 'ENDED' }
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
  private sub: Subscription | null = null

  readonly state = this.stateSignal.asReadonly()
  readonly connection = computed(() => this.state().connection)
  readonly connectionProblem = computed(() => this.state().connectionProblem)
  readonly role = computed(() => this.state().role)
  readonly status = computed(() => this.state().status)
  readonly connected = computed(() => this.state().connected)
  readonly participants = computed(() => this.state().participants)
  readonly error = computed(() => this.state().error)
  /** launched and not ended */
  readonly isRunning = computed(() => this.status() === 'LIVE' || this.status() === 'PAUSED')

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
    this.stateSignal.update(state => ({
      ...state,
      connection,
      connectionProblem: connection === 'open' || connection === 'connecting' ? null : state.connectionProblem,
    }))
  }

  onClosed(info: RtsCloseInfo): void {
    let problem = this.state().connectionProblem
    if (info.gaveUp) {
      problem = 'UNREACHABLE'
    } else if (info.code === RTS_CLOSE_FULL) {
      problem = 'FULL'
    } else if (info.willRetry) {
      problem = null
    }
    this.stateSignal.update(state => ({ ...state, connectionProblem: problem }))
  }

  /** back to the initial state, e.g. before following another room */
  reset(): void {
    this.stateSignal.set(LI_PLAY_INITIAL_STATE)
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
