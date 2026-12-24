import { BehaviorSubject, Subject } from 'rxjs'
import { distinctUntilChanged } from 'rxjs/operators'
import { LiQuestionType } from '../models/li-question.model'
import {
  LiConnectionState,
  LiPerson,
  LiReport,
  LiReportQuestion,
  LiRole,
  LiRunStatus,
  RTS_CLOSE_NORMAL,
  RTS_STOP_CLOSE_CODES,
  RtsCloseInfo,
  RtsFrame,
  RtsJoinResult,
} from '../models/li-play.model'
import { LiPlayFeatures } from '../tokens/li-play.tokens'
import { liQuestionIndexFromId } from './rts-adapter'
import { RTS_ERROR_CLOSED, RTS_ERROR_NOT_CONNECTED, RTS_ERROR_TIMEOUT, RtsConnection, RtsRequestError } from './rts-connection'

export interface FakeRtsAutoJoin {
  /** a demo learner joins this often once the session is LIVE; default 3000 */
  everyMs?: number
  /** stop after this many; default 12 */
  max?: number
  /** names to use, in order; defaults to a built-in list */
  names?: string[]
}

export interface FakeRtsSimulateAnswers {
  /** one connected learner answers this often while answers are open; default 1500 */
  everyMs?: number
  /** 0 to 1, for a choice or a word; default a seeded generator, so a run repeats */
  random?: () => number
}

/**
 * Demo tabs linked over a BroadcastChannel (one browser): the source is a full fake and posts every frame it emits;
 * a follower simulates nothing, says hello on connect (the source answers with its SESSION_STATE) and then emits
 * what it receives. The PC page makes the coordinator the source and the stage a follower.
 */
export interface FakeRtsMirror {
  /** the BroadcastChannel name, e.g. 'li-demo-<rtsCode>' */
  channel: string
  role: 'source' | 'follower'
}

/** what the linked demo tabs post to each other */
export type FakeRtsMirrorMessage = { kind: 'li-fake-hello' } | { kind: 'li-fake-frame', frame: RtsFrame }

interface FakeMirrorChannel {
  onmessage: ((event: { data: any }) => void) | null
  postMessage(message: any): void
  close(): void
}

export interface FakeRtsOptions {
  role?: LiRole
  roomId?: string
  /** the first SESSION_STATE; default WAITING */
  status?: LiRunStatus
  /** people already in the room, newest first */
  participants?: LiPerson[]
  /** frames and replies arrive after this many ms; 0 (default) delivers them synchronously */
  latencyMs?: number
  /** requests never get a reply, so they time out (requestTimeoutMs) */
  holdRequests?: boolean
  requestTimeoutMs?: number
  /** a request for this event gets an ERROR reply with the code, e.g. { START_SESSION: 'NOT_LIVE' } */
  failWith?: Record<string, string>
  /**
   * B5: also send coordinator sockets SESSION_STARTED and QUESTION_PUSHED (the RTS doc sends them to participants
   * only; the _RESULT tells the socket that asked)
   */
  coordinatorEvents?: boolean
  /** demo mode: learners keep joining after launch (and some leave) */
  autoJoin?: FakeRtsAutoJoin | boolean
  /** the controls the RTS doc lacks (B7, B8, B12, B14); a request for one that is off gets UNKNOWN_EVENT */
  features?: Partial<LiPlayFeatures>
  /** after a push, the connected learners answer one by one, by question type, until answers close */
  simulateAnswers?: FakeRtsSimulateAnswers | boolean
  /** PUSH_QUESTION_RESULT carries only {pushId, endsAt}, as the RTS doc has it (no questionId / questionIndex) */
  bareReplies?: boolean
  /** link demo tabs: a source posts its frames, a follower plays them (see FakeRtsMirror) */
  mirror?: FakeRtsMirror
  /** role PARTICIPANT: this socket's learner, for SUBMIT_ANSWER and myAnswer; default 'me' */
  selfUserId?: string
  /**
   * The fake closes a timed question itself when its time runs out (default true), standing in for the coordinator's
   * STOP_ANSWERS TIMER. false behaves like the real server, which keeps no timer (protocol §8).
   */
  runTimer?: boolean
  /**
   * the form's question ids in order (the stored UUIDs), to tell where a pushed questionId sits; without them a 'Q<n>' id
   * gives its place, and any other id the order it was first pushed in
   */
  questionIds?: string[]
}

const DEMO_NAMES = [
  'Anita Sharma', 'Rahul Verma', 'Priya Nair', 'Arjun Mehta', 'Kavya Iyer', 'Rohan Gupta',
  'Sneha Patil', 'Vikram Singh', 'Meera Joshi', 'Aditya Rao', 'Pooja Desai', 'Karan Malhotra',
]

/** words for a simulated word cloud, Devanagari included */
const DEMO_WORDS = [
  'design', 'users', 'empathy', 'research', 'prototype', 'simple', 'feedback', 'clarity', 'सहयोग', 'नवाचार',
  'testing', 'flow', 'colour', 'access', 'सरल', 'journey',
]

/** texts for simulated open-ended answers */
const DEMO_TEXTS = [
  'Start with what the learner already knows.',
  'Short sessions with a quick recap work best for me.',
  'More hands-on examples, please.',
  'उदाहरणों से समझना आसान होता है।',
  'Group discussions helped me the most.',
  'I would like the slides shared before the session.',
  'Pair work and peer review.',
  'Keep the pace steady and check in often.',
]

/** one learner's answer as the fake keeps it: who, when, and what (choice positions, words or text) */
interface FakeAnswer {
  userId: string
  name: string
  answeredAt: number
  /** SINGLE / MULTI: the option positions chosen */
  choice?: number[]
  /** WORD_CLOUD: the words, trimmed and lower-cased */
  words?: string[]
  /** TEXT */
  text?: string
}

/** what the fake keeps for a pushed question (the live one, and every one before it for the report) */
interface FakePush {
  pushId: string
  questionId: string
  questionIndex: number | null
  type: LiQuestionType
  text: string
  /** option texts, by position */
  options: string[]
  /** option ids, by position (the push's own, else the position) */
  optionIds: string[]
  /** option images, by position (null: none) */
  optionImages: (string | null)[]
  /** the answer key as positions */
  correct: number[] | null
  maxChars?: number
  maxWords?: number
  questionCount?: number
  timerSec: number | null
  endsAt: number | null
  answersOpen: boolean
  resultsShown: boolean
  revealed: boolean
  counts: number[]
  words: Record<string, number>
  /** who answered and what, in order */
  answered: FakeAnswer[]
  textAnswers: { userId: string, name: string, text: string, answeredAt: number }[]
}

/** a small seeded generator (mulberry32), so a simulated run repeats */
function seededRandom(seed: number): () => number {
  let value = seed >>> 0
  return () => {
    // tslint:disable:no-bitwise
    value = (value + 0x6d2b79f5) >>> 0
    let t = value
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    // tslint:enable:no-bitwise
  }
}

/**
 * A scripted RTS connection that follows the RTS doc's rules without a backend (screens spec §4.4):
 * every connect counts a new pass and sends SESSION_STATE; START_SESSION, PUSH_QUESTION, STOP_ANSWERS,
 * RESUME_ANSWERS, SHOW_RESULTS, REVEAL_ANSWER and END_SESSION are answered, and HIDE_RESULTS / UPDATE_TIMER when
 * their feature is on; the timer closes answers; simulateAnswers plays the learners. emit() and simulateClose()
 * drive the rest. Swap it in with LI_RTS_CONNECTION_FACTORY. With mirror, demo tabs share one simulated room.
 *
 * With role PARTICIPANT it is a learner's socket in a simulated room: SUBMIT_ANSWER is answered (RECORDED or
 * NOT_RECORDED with the reason), SESSION_STATE carries myAnswer, and drive() plays the coordinator (START_SESSION,
 * PUSH_QUESTION, …), sending the learner the events the RTS doc sends participants. The room outlives the socket:
 * close() (Leave) keeps it running, frames are only delivered while connected, and destroy() stops it.
 */
export class FakeRtsConnection implements RtsConnection {
  private readonly eventsSubject = new Subject<RtsFrame>()
  private readonly stateSubject = new BehaviorSubject<LiConnectionState>('idle')
  private readonly closedSubject = new Subject<RtsCloseInfo>()

  readonly events$ = this.eventsSubject.asObservable()
  readonly state$ = this.stateSubject.asObservable().pipe(distinctUntilChanged())
  readonly closed$ = this.closedSubject.asObservable()

  role: LiRole | null
  rtsCode: string | null = null
  /** the pass handed to the last connect, if any */
  connectJoin: RtsJoinResult | null = null
  /** one per connect and reconnect */
  passCount = 0
  /** every request sent, LEAVE included */
  readonly sent: { event: string, requestId: string, data: any }[] = []

  status: LiRunStatus
  participants: LiPerson[]
  readonly roomId: string
  /** role PARTICIPANT: who this socket is */
  readonly selfUserId: string
  readonly features: LiPlayFeatures

  private seq = 0
  private pushSeq = 0
  /** questionIds in the order they were first pushed, for ids the form list and 'Q<n>' cannot place */
  private readonly pushedIds: string[] = []
  private autoJoinTimer: any = null
  private autoJoined = 0
  private current: FakePush | null = null
  /** every pushed question, oldest first, kept with its answers after it closes and after END_SESSION (report) */
  private readonly runs: FakePush[] = []
  /** when END_SESSION ended the run */
  private endedAt: number | null = null
  /** the questions that closed, oldest first (B14) */
  private readonly done: { pushId: string, questionId: string, questionIndex: number | null, closedAt: number, total: number }[] = []
  private expiryTimer: any = null
  private answerTimer: any = null
  private readonly random: () => number
  private readonly timers = new Set<any>()
  private readonly held = new Map<string, { resolve: (frame: RtsFrame) => void, reject: (error: RtsRequestError) => void }>()
  private mirrorChannel: FakeMirrorChannel | null = null

  constructor(private readonly options: FakeRtsOptions = {}) {
    this.role = options.role || 'COORDINATOR'
    this.roomId = options.roomId || 'room-fake'
    this.selfUserId = options.selfUserId || 'me'
    this.status = options.status || 'WAITING'
    this.participants = (options.participants || []).map(person => ({ ...person }))
    this.features = {
      updateTimer: false, hideResults: false, respondents: false, questionProgress: false,
      ...(options.features || {}),
    }
    const simulate = options.simulateAnswers
    this.random = simulate && simulate !== true && simulate.random ? simulate.random : seededRandom(20261201)
  }

  get state(): LiConnectionState {
    return this.stateSubject.value
  }

  /** who is connected right now */
  get connected(): number {
    return this.participants.filter(person => person.connected).length
  }

  /** a mirror follower: it only plays what the source tab posts */
  get isFollower(): boolean {
    return !!this.options.mirror && this.options.mirror.role === 'follower'
  }

  /** a learner's socket */
  get isParticipant(): boolean {
    return this.role === 'PARTICIPANT'
  }

  /** the live question's id, or null */
  get currentPushId(): string | null {
    return this.current ? this.current.pushId : null
  }

  connect(rtsCode: string, join?: RtsJoinResult | null): void {
    this.rtsCode = rtsCode
    this.connectJoin = join || null
    this.openMirror()
    this.open()
  }

  retry(): void {
    this.open()
  }

  request<T = any>(event: string, data?: any): Promise<RtsFrame<T>> {
    if (this.state !== 'open') {
      return Promise.reject(new RtsRequestError(RTS_ERROR_NOT_CONNECTED))
    }
    const requestId = this.nextRequestId()
    this.sent.push({ event, requestId, data: data === undefined ? {} : data })
    if (this.isFollower) {
      // a follower only plays the source's frames; it has nothing to answer with
      return Promise.reject(new RtsRequestError('FORBIDDEN'))
    }
    return new Promise<RtsFrame<T>>((resolve, reject) => {
      this.held.set(requestId, { resolve, reject })
      if (this.options.holdRequests) {
        this.later(() => {
          if (this.held.delete(requestId)) {
            reject(new RtsRequestError(RTS_ERROR_TIMEOUT))
          }
        }, this.options.requestTimeoutMs || 10000)
        return
      }
      this.deliver(() => this.answer(event, requestId, data))
    })
  }

  leave(): void {
    if (this.state === 'open') {
      this.sent.push({ event: 'LEAVE', requestId: this.nextRequestId(), data: {} })
    }
    this.close()
  }

  close(): void {
    // a learner's socket closes, the room carries on (its timers keep running until destroy)
    if (!this.isParticipant) {
      this.stopTimers()
    }
    this.closeMirror()
    this.rejectHeld(RTS_ERROR_CLOSED)
    if (this.state !== 'idle') {
      this.stateSubject.next('closed')
    }
  }

  /** stop the simulated room for good: every timer, and the socket */
  destroy(): void {
    this.stopTimers()
    this.close()
  }

  /**
   * Play the coordinator in this room: the request runs as if a coordinator sent it (START_SESSION, PUSH_QUESTION,
   * STOP_ANSWERS, RESUME_ANSWERS, SHOW_RESULTS, REVEAL_ANSWER, END_SESSION, …) and this socket gets the events, not the
   * _RESULT. Returns the refusal code, or null when it went ahead.
   */
  drive(event: string, data?: any): string | null {
    return this.answer(event, null, data === undefined ? {} : data, false)
  }

  /** the coordinator drops: PAUSED, COORDINATOR_AWAY */
  coordinatorAway(): void {
    if (this.status === 'LIVE') {
      this.status = 'PAUSED'
      this.emit({ event: 'COORDINATOR_AWAY', data: {} })
    }
  }

  /** the coordinator is back: LIVE, COORDINATOR_BACK */
  coordinatorBack(): void {
    if (this.status === 'PAUSED') {
      this.status = 'LIVE'
      this.emit({ event: 'COORDINATOR_BACK', data: {} })
    }
  }

  /** role PARTICIPANT: this learner has an answer for the live question */
  get selfAnswered(): boolean {
    return !!this.current && this.current.answered.some(item => item.userId === this.selfUserId)
  }

  /** send any server frame as it is (ts and roomId filled in) */
  emit(frame: RtsFrame): void {
    this.send({ roomId: this.roomId, ts: Date.now(), ...frame })
  }

  /** a learner joins: PARTICIPANT_JOINED with the new connected count */
  addParticipant(person: Partial<LiPerson> & { userId: string, name: string }): void {
    const joined: LiPerson = { joinedAt: Date.now(), ...person, connected: true }
    this.participants = [joined, ...this.participants.filter(item => item.userId !== joined.userId)]
    const { connected: _ignored, ...data } = joined
    this.emit({ event: 'PARTICIPANT_JOINED', data: { ...data, connected: this.connected } })
  }

  /** a learner leaves: PARTICIPANT_LEFT with the new connected count */
  removeParticipant(userId: string): void {
    const person = this.participants.find(item => item.userId === userId)
    if (person) {
      person.connected = false
    }
    this.emit({ event: 'PARTICIPANT_LEFT', data: { userId, name: person ? person.name : '', connected: this.connected } })
  }

  /**
   * A learner answers the live question, as the server would see it: the counts, LIVE_STATS, LIVE_RESULTS,
   * LIVE_TEXT_ANSWERS for open-ended, and ANSWER_RECEIVED with the respondents feature. Ignored when answers are
   * closed or the learner already answered. choice: option positions; words: up to 3; text: open-ended.
   */
  submitAnswer(userId: string, answer: { choice?: number[], words?: string[], text?: string }): boolean {
    const push = this.current
    if (!push || !push.answersOpen || this.status !== 'LIVE' || push.answered.some(item => item.userId === userId)) {
      return false
    }
    const person = this.participants.find(item => item.userId === userId)
    const name = person ? person.name : userId
    const answeredAt = Date.now()
    const kept: FakeAnswer = { userId, name, answeredAt }
    if (push.type === 'SINGLE' || push.type === 'MULTI') {
      const valid = (answer.choice || []).filter(at => at >= 0 && at < push.counts.length)
        .filter((at, position, list) => list.indexOf(at) === position)
      const choice = push.type === 'SINGLE' ? valid.slice(0, 1) : valid
      choice.forEach(at => push.counts[at] += 1)
      kept.choice = choice
    } else if (push.type === 'WORD_CLOUD') {
      // kept as the learner wrote it; a spelling that differs only in case counts under the first one given
      const words = (answer.words || []).slice(0, 3).map(word => word.trim()).filter(Boolean)
      words.forEach(word => {
        const key = Object.keys(push.words).find(given => given.toLocaleLowerCase() === word.toLocaleLowerCase()) || word
        push.words[key] = (push.words[key] || 0) + 1
      })
      kept.words = words
    } else {
      push.textAnswers.push({ userId, name, text: answer.text || '', answeredAt })
      kept.text = answer.text || ''
    }
    push.answered.push(kept)
    this.emit({ event: 'LIVE_STATS', data: { pushId: push.pushId, connected: this.connected, answered: push.answered.length } })
    if (push.type === 'TEXT') {
      this.emit({ event: 'LIVE_TEXT_ANSWERS', data: { pushId: push.pushId, items: [{ name, text: answer.text || '', answeredAt }] } })
    } else {
      this.emit({ event: 'LIVE_RESULTS', data: { pushId: push.pushId, ...this.resultsOf(push) } })
    }
    if (this.features.respondents) {
      this.emit({ event: 'ANSWER_RECEIVED', data: { pushId: push.pushId, questionId: push.questionId, ...this.answerFields(push, kept) } })
    }
    return true
  }

  /** the live timer runs out now: ANSWERS_STOPPED {reason: TIMER} */
  expireTimer(): void {
    if (this.current && this.current.answersOpen) {
      this.stopAnswers('TIMER')
    }
  }

  /** the socket closes with this code; the fake reconnects (new pass, SESSION_STATE) like the real one */
  simulateClose(code: number): void {
    this.rejectHeld(RTS_ERROR_CLOSED)
    if (RTS_STOP_CLOSE_CODES.indexOf(code) >= 0) {
      this.stopTimers()
      this.stateSubject.next('closed')
      this.closedSubject.next({ code, willRetry: false, gaveUp: false })
      return
    }
    this.stateSubject.next('reconnecting')
    this.closedSubject.next({ code, willRetry: true, gaveUp: false })
    this.deliver(() => this.open())
  }

  /** the run is over (SESSION_ENDED seen, or validate refused with RTS_RUN_ENDED): closed for good, no reconnect */
  simulateRunEnded(code = RTS_CLOSE_NORMAL): void {
    this.rejectHeld(RTS_ERROR_CLOSED)
    this.stopAutoJoin()
    this.stopTimers()
    this.stateSubject.next('closed')
    this.closedSubject.next({ code, willRetry: false, gaveUp: false, ended: true })
  }

  /** the socket closes and every reconnect attempt fails, so the screen offers Retry */
  simulateUnreachable(code = 1006): void {
    this.rejectHeld(RTS_ERROR_CLOSED)
    this.stopAutoJoin()
    this.stateSubject.next('reconnecting')
    this.closedSubject.next({ code, willRetry: true, gaveUp: false })
    this.stateSubject.next('closed')
    this.closedSubject.next({ code, willRetry: false, gaveUp: true })
  }

  /** answer a held request (holdRequests) as the server would */
  releaseRequests(): void {
    const ids = Array.from(this.held.keys())
    ids.forEach(requestId => {
      const request = this.sent.find(item => item.requestId === requestId)
      if (request) {
        this.answer(request.event, requestId, request.data)
      }
    })
  }

  /**
   * The run's report (B16), as the demo host serves it: one entry per pushed question (the latest push of a
   * question), in form order, with the responses, the counts / top 30 words / open-ended answers (no names), and for
   * a graded choice question how many answered correctly by the answer key (MULTI: exactly the correct set).
   */
  report(): LiReport {
    const latest = this.latestRuns()
    const questions = Array.from(latest.keys()).sort((a, b) => a - b)
      .map(index => this.reportQuestion(index, latest.get(index) as FakePush))
    const report: LiReport = { roomId: this.roomId, questions }
    if (this.endedAt !== null) {
      report.endedAt = this.endedAt
    }
    return report
  }

  /**
   * Who responded to a question (B8), in answer order: with optionPosition, only who chose that option (choice
   * questions); without it, everyone. Empty for a question that was not pushed.
   */
  respondents(questionIndex: number, optionPosition?: number): LiPerson[] {
    const push = this.latestRuns().get(questionIndex)
    if (!push) {
      return []
    }
    return push.answered
      .filter(item => optionPosition === undefined || optionPosition === null
        || (item.choice || []).indexOf(optionPosition) >= 0)
      .map(item => {
        const person = this.participants.find(candidate => candidate.userId === item.userId)
        const row: LiPerson = { userId: item.userId, name: item.name, joinedAt: item.answeredAt, connected: !!person && person.connected }
        if (person && person.avatarUrl) {
          row.avatarUrl = person.avatarUrl
        }
        if (person && person.designation) {
          row.designation = person.designation
        }
        if (person && person.code) {
          row.code = person.code
        }
        return row
      })
  }

  /** the full state, as sent after every connect */
  sessionState(): RtsFrame {
    const data: any = {
      role: this.role,
      status: this.status,
      roomId: this.roomId,
      connected: this.connected,
      participants: this.participants.map(person => ({ ...person })),
      currentPush: this.current ? this.currentPushState(this.current) : null,
    }
    if (this.features.questionProgress) {
      data.pushes = this.done.map(item => ({ ...item }))
    }
    if (this.isParticipant) {
      // the RTS doc's myAnswer is only {status} (B11)
      data.myAnswer = this.selfAnswered ? { status: 'RECORDED' } : null
    }
    return { event: 'SESSION_STATE', roomId: this.roomId, ts: Date.now(), data }
  }

  private currentPushState(push: FakePush): any {
    const state: any = {
      ...this.pushPayload(push, !this.isParticipant || push.revealed),
      answered: push.answered.length,
      resultsShown: push.resultsShown,
      answerRevealed: push.revealed,
      results: this.resultsOf(push),
      textAnswers: push.textAnswers.map(item => ({ name: item.name, text: item.text, answeredAt: item.answeredAt })),
    }
    if (this.isParticipant && !push.resultsShown) {
      // a participant gets result data only once results were shown (§6.1)
      delete state.results
    }
    if (this.isParticipant) {
      // the named answers are the coordinator's; a learner gets them without names once revealed
      delete state.textAnswers
      if (push.type === 'TEXT' && push.revealed) {
        state.answers = push.textAnswers.map(item => ({ text: item.text }))
      }
    }
    if (this.features.respondents) {
      state.respondents = push.answered.map(item => ({ userId: item.userId, name: item.name, answeredAt: item.answeredAt }))
      if (push.type === 'SINGLE' || push.type === 'MULTI') {
        // one group per option, in the question's order, even when nobody chose it; respondents oldest first (§6.1)
        const key = this.keyIds(push)
        const graded = key.length > 0
        state.responderGroups = push.optionIds.map((optionId, at) => {
          const respondents = push.answered.filter(item => (item.choice || []).indexOf(at) >= 0)
            .map(item => this.answerFields(push, item))
          return {
            optionId, label: String.fromCharCode(65 + at), text: push.options[at] || '',
            correct: graded ? key.indexOf(optionId) >= 0 : null, count: respondents.length, respondents,
          }
        })
      } else {
        state.responders = push.answered.map(item => this.answerFields(push, item))
      }
    }
    return state
  }

  /** one answer as ANSWER_RECEIVED and the coordinator's responder lists carry it (§6) */
  private answerFields(push: FakePush, item: FakeAnswer): any {
    const fields: any = { userId: item.userId, name: item.name, answeredOn: item.answeredAt }
    if (push.type === 'SINGLE' || push.type === 'MULTI') {
      const chosen = (item.choice || []).map(at => push.optionIds[at]).filter(id => id !== undefined)
      const key = this.keyIds(push)
      fields.choice = chosen
      fields.isCorrect = key.length
        ? chosen.length === key.length && chosen.every(id => key.indexOf(id) >= 0)
        : null
    } else if (push.type === 'WORD_CLOUD') {
      fields.words = (item.words || []).slice()
    }
    return fields
  }

  /** where a questionId sits in the form: the form's ids, then 'Q<n>', then the order it was first pushed in */
  private indexOfQuestion(questionId: string): number | null {
    const index = liQuestionIndexFromId(questionId, this.options.questionIds)
    if (index !== null) {
      return index
    }
    if (!questionId) {
      return null
    }
    if (this.pushedIds.indexOf(questionId) < 0) {
      this.pushedIds.push(questionId)
    }
    return this.pushedIds.indexOf(questionId)
  }

  /** by question index, the latest push of each question */
  private latestRuns(): Map<number, FakePush> {
    const latest = new Map<number, FakePush>()
    this.runs.forEach(push => {
      const index = push.questionIndex !== null && isFinite(push.questionIndex)
        ? push.questionIndex : this.indexOfQuestion(push.questionId)
      if (index !== null) {
        latest.set(index, push)
      }
    })
    return latest
  }

  private reportQuestion(questionIndex: number, push: FakePush): LiReportQuestion {
    const question: LiReportQuestion = { questionIndex, total: push.answered.length }
    if (push.type === 'SINGLE' || push.type === 'MULTI') {
      question.counts = push.counts.slice()
      if (push.correct && push.correct.length) {
        const key = push.correct.map(Number).sort((a, b) => a - b)
        question.correctCount = push.answered.filter(item => {
          const chosen = (item.choice || []).slice().sort((a, b) => a - b)
          return chosen.length === key.length && chosen.every((at, position) => at === key[position])
        }).length
      }
    } else if (push.type === 'WORD_CLOUD') {
      question.words = (this.resultsOf(push).top as { word: string, count: number }[]).map(item => [item.word, item.count])
    } else {
      question.textAnswers = push.answered.map(item => ({ text: item.text || '', answeredAt: item.answeredAt }))
    }
    return question
  }

  /** the push as QUESTION_PUSHED carries it; the answer key only for a coordinator */
  private pushPayload(push: FakePush, forCoordinator: boolean): any {
    const payload: any = {
      pushId: push.pushId,
      questionId: push.questionId,
      type: push.type,
      text: push.text,
      options: push.options.map((text, at) => ({ id: push.optionIds[at], text, imageUrl: push.optionImages[at] || null })),
      endsAt: push.endsAt,
      answersOpen: push.answersOpen,
    }
    if (push.maxChars !== undefined) {
      payload.maxChars = push.maxChars
    }
    if (push.maxWords !== undefined) {
      payload.maxWords = push.maxWords
    }
    if (push.questionCount !== undefined) {
      payload.questionCount = push.questionCount
    }
    if (this.features.questionProgress && push.questionIndex !== null) {
      payload.questionIndex = push.questionIndex
    }
    if (push.type === 'SINGLE' || push.type === 'MULTI') {
      payload.mode = push.correct ? 'GRADED' : 'POLL'
    }
    if (forCoordinator && push.correct) {
      payload.correctOptionIds = this.keyIds(push)
    }
    return payload
  }

  private resultsOf(push: FakePush): any {
    if (push.type === 'WORD_CLOUD') {
      const top = Object.keys(push.words)
        .map(word => ({ word, count: push.words[word] }))
        // most given first; a tie in alphabetical order, whatever the case
        .sort((a, b) => (b.count - a.count) || a.word.localeCompare(b.word, undefined, { sensitivity: 'base' }))
        .slice(0, 30)
      return { total: push.answered.length, top }
    }
    if (push.type === 'TEXT') {
      return { total: push.answered.length }
    }
    // choice counts keyed by option id (§6.2)
    const counts: Record<string, number> = {}
    push.optionIds.forEach((id, at) => {
      counts[id] = push.counts[at]
    })
    return { total: push.answered.length, counts }
  }

  /** the answer key as option ids */
  private keyIds(push: FakePush): string[] {
    return (push.correct || []).map(at => push.optionIds[at]).filter(id => id !== undefined)
  }

  private open(): void {
    this.stateSubject.next(this.passCount > 0 ? 'reconnecting' : 'connecting')
    if (this.isFollower) {
      this.deliver(() => {
        this.passCount += 1
        this.stateSubject.next('open')
        this.postMirror({ kind: 'li-fake-hello' })
      })
      return
    }
    this.deliver(() => {
      this.passCount += 1
      this.stateSubject.next('open')
      this.send(this.sessionState())
      this.startAutoJoin()
      this.startAnswering()
    })
  }

  /** an error code for a request the fake refuses, or null to go ahead */
  private refusal(event: string, data: any): string | null {
    const failWith = this.options.failWith && this.options.failWith[event]
    if (failWith) {
      return failWith
    }
    const needsLive = ['PUSH_QUESTION', 'STOP_ANSWERS', 'RESUME_ANSWERS', 'SHOW_RESULTS', 'HIDE_RESULTS', 'REVEAL_ANSWER',
      'UPDATE_TIMER']
    if ((event === 'UPDATE_TIMER' && !this.features.updateTimer) || (event === 'HIDE_RESULTS' && !this.features.hideResults)) {
      return 'UNKNOWN_EVENT'
    }
    if (needsLive.indexOf(event) >= 0 && this.status !== 'LIVE' && this.status !== 'PAUSED') {
      return 'NOT_LIVE'
    }
    if (event === 'PUSH_QUESTION' && (!data || !data.question || !data.question.type)) {
      return 'BAD_MESSAGE'
    }
    if (needsLive.indexOf(event) >= 0 && event !== 'PUSH_QUESTION') {
      if (!this.current || (data && data.pushId && data.pushId !== this.current.pushId)) {
        return 'NOT_CURRENT_QUESTION'
      }
    }
    if (event === 'REVEAL_ANSWER' && this.current && !this.current.correct && this.current.type !== 'TEXT') {
      // a poll or word cloud: nothing to reveal (the server's reveal())
      return 'NOT_GRADED'
    }
    return null
  }

  /** a request answered as the server would; sendReply false (drive): no _RESULT is sent. The refusal code, or null. */
  private answer(event: string, requestId: string | null, data: any, sendReply = true): string | null {
    const pending = requestId ? this.held.get(requestId) : undefined
    if (requestId) {
      this.held.delete(requestId)
    }
    const code = this.refusal(event, data)
    if (code) {
      const failed: RtsFrame = {
        event: `${event}_RESULT`, requestId: requestId || undefined, roomId: this.roomId, ts: Date.now(),
        status: 'ERROR', error: { code, message: code },
      }
      if (sendReply) {
        this.send(failed)
      }
      if (pending) {
        pending.reject(new RtsRequestError(code, code, failed))
      }
      return code
    }
    let result: any = {}
    const after: (() => void)[] = []
    switch (event) {
      case 'START_SESSION':
        this.status = 'LIVE'
        result = { status: 'LIVE' }
        after.push(() => {
          if (this.options.coordinatorEvents || this.isParticipant) {
            this.emit({ event: 'SESSION_STARTED', data: { status: 'LIVE' } })
          }
          this.startAutoJoin()
        })
        break
      case 'PUSH_QUESTION': {
        const push = this.push(data)
        result = this.options.bareReplies
          ? { pushId: push.pushId, endsAt: push.endsAt }
          : { pushId: push.pushId, questionId: push.questionId, endsAt: push.endsAt, answersOpen: true }
        if (!this.options.bareReplies && this.features.questionProgress && push.questionIndex !== null) {
          result.questionIndex = push.questionIndex
        }
        after.push(() => {
          if (this.options.coordinatorEvents || this.isParticipant) {
            // a learner never gets the answer key with the question
            this.emit({ event: 'QUESTION_PUSHED', data: this.pushPayload(push, !this.isParticipant) })
          }
          this.startAnswering()
        })
        break
      }
      case 'STOP_ANSWERS': {
        const push = this.current as FakePush
        result = { pushId: push.pushId, answered: push.answered.length }
        const reason = data && data.reason === 'TIMER' ? 'TIMER' : 'BY_COORDINATOR'
        // the first close wins; a later stop changes nothing (§5.3)
        after.push(() => {
          if (push.answersOpen) {
            this.stopAnswers(reason)
          }
        })
        break
      }
      case 'RESUME_ANSWERS': {
        const push = this.current as FakePush
        this.setTimer(push, this.timerFrom(data, null))
        push.answersOpen = true
        // like the server (Frames.map drops nulls): no timer means no endsAt field at all
        result = push.endsAt === null ? { pushId: push.pushId } : { pushId: push.pushId, endsAt: push.endsAt }
        const resumed = { ...result }
        after.push(() => {
          this.emit({ event: 'ANSWERS_RESUMED', data: resumed })
          this.startAnswering()
        })
        break
      }
      case 'UPDATE_TIMER': {
        const push = this.current as FakePush
        this.setTimer(push, this.timerFrom(data, null), !push.answersOpen)
        result = { pushId: push.pushId, endsAt: push.endsAt }
        after.push(() => this.emit({ event: 'TIMER_UPDATED', data: { pushId: push.pushId, endsAt: push.endsAt } }))
        break
      }
      case 'SHOW_RESULTS': {
        const push = this.current as FakePush
        push.resultsShown = true
        const shown = this.resultsOf(push)
        after.push(() => this.emit({ event: 'RESULTS_SHOWN', data: { pushId: push.pushId, results: shown } }))
        break
      }
      case 'HIDE_RESULTS': {
        const push = this.current as FakePush
        push.resultsShown = false
        after.push(() => this.emit({ event: 'RESULTS_HIDDEN', data: { pushId: push.pushId } }))
        break
      }
      case 'REVEAL_ANSWER': {
        const push = this.current as FakePush
        push.revealed = true
        // open-ended: the answers, oldest first and without names (learners get no LIVE_TEXT_ANSWERS); else the key
        const revealed: any = push.type === 'TEXT'
          ? { pushId: push.pushId, answers: push.textAnswers.map(item => ({ text: item.text })) }
          : { pushId: push.pushId, correctOptionIds: this.keyIds(push) }
        after.push(() => this.emit({ event: 'ANSWER_REVEALED', data: revealed }))
        break
      }
      case 'SUBMIT_ANSWER': {
        // the status is on the frame: RECORDED / NOT_RECORDED with error.code (§3.2, §5.6)
        const outcome = this.submitSelf(data)
        const reply: RtsFrame = {
          event: 'SUBMIT_ANSWER_RESULT', requestId: requestId || undefined, roomId: this.roomId, ts: Date.now(),
          status: outcome.status, data: { pushId: data && data.pushId },
        }
        if (outcome.reason) {
          reply.error = { code: outcome.reason, message: outcome.reason }
        }
        if (sendReply) {
          this.send(reply)
        }
        if (pending) {
          pending.resolve(reply)
        }
        return null
      }
      case 'END_SESSION':
        this.closeCurrent()
        this.status = 'ENDED'
        this.endedAt = Date.now()
        result = { pushed: this.pushSeq, participants: this.participants.length }
        after.push(() => {
          this.emit({ event: 'SESSION_ENDED', data: { reason: 'COORDINATOR_ENDED' } })
          this.simulateRunEnded(RTS_CLOSE_NORMAL)
        })
        break
    }
    const reply: RtsFrame = {
      event: `${event}_RESULT`, requestId: requestId || undefined, roomId: this.roomId, ts: Date.now(), status: 'OK', data: result,
    }
    if (sendReply) {
      this.send(reply)
    }
    if (pending) {
      pending.resolve(reply)
    }
    after.forEach(run => run())
    return null
  }

  /**
   * This learner's SUBMIT_ANSWER: RECORDED, or NOT_RECORDED with the reason. choice holds option ids, which are the
   * positions here (the fake pushes plain texts).
   */
  private submitSelf(data: any): { status: string, reason?: string } {
    const push = this.current
    if (!data || !data.pushId) {
      return { status: 'NOT_RECORDED', reason: 'INVALID_ANSWER' }
    }
    if (!push) {
      return { status: 'NOT_RECORDED', reason: 'NO_ACTIVE_QUESTION' }
    }
    if (data.pushId !== push.pushId) {
      return { status: 'NOT_RECORDED', reason: 'NOT_CURRENT_QUESTION' }
    }
    if (push.answered.some(item => item.userId === this.selfUserId)) {
      return { status: 'NOT_RECORDED', reason: 'ALREADY_ANSWERED' }
    }
    // closed, not LIVE (paused included) or past the deadline: ANSWERS_STOPPED (§5.6)
    if (!push.answersOpen || this.status !== 'LIVE') {
      return { status: 'NOT_RECORDED', reason: 'ANSWERS_STOPPED' }
    }
    // option ids, not positions (§5.6)
    let choice: number[] | undefined
    if (push.type === 'SINGLE' || push.type === 'MULTI') {
      const ids: any[] = Array.isArray(data.choice) ? data.choice : []
      choice = ids.map(id => push.optionIds.indexOf(String(id)))
      const distinct = choice.filter((at, position, list) => list.indexOf(at) === position)
      if (!choice.length || choice.some(at => at < 0) || distinct.length !== choice.length
        || (push.type === 'SINGLE' && choice.length !== 1)) {
        return { status: 'NOT_RECORDED', reason: 'INVALID_ANSWER' }
      }
    }
    this.submitAnswer(this.selfUserId, {
      choice,
      words: Array.isArray(data && data.words) ? data.words.map((word: any) => String(word)) : undefined,
      text: data && typeof data.text === 'string' ? data.text : undefined,
    })
    return { status: 'RECORDED' }
  }

  /** a valid timer in seconds from a request, or the fallback; null means no limit */
  private timerFrom(data: any, fallback: number | null): number | null {
    if (data && 'timerSec' in data) {
      const value = Number(data.timerSec)
      return data.timerSec !== null && isFinite(value) && value > 0 ? value : null
    }
    return fallback
  }

  /** a new live question; the previous one closes (NEXT_QUESTION) */
  private push(data: any): FakePush {
    this.closeCurrent()
    this.pushSeq += 1
    const question = data.question
    // option objects {id, text} (the protocol, §5.2) or plain texts (older shapes)
    const rawOptions: any[] = Array.isArray(question.options) ? question.options : []
    const options: string[] = rawOptions.map(option => option && typeof option === 'object' ? String(option.text || '') : String(option))
    const optionImages: (string | null)[] = rawOptions.map(option =>
      option && typeof option === 'object' && typeof option.imageUrl === 'string' && option.imageUrl ? option.imageUrl : null)
    const optionIds: string[] = rawOptions.map((option, at) =>
      option && typeof option === 'object' && option.id !== undefined && option.id !== null ? String(option.id) : String(at))
    // the answer key: correctOptionIds (ids, the protocol) or correct (positions, older shapes)
    const key: number[] = Array.isArray(question.correctOptionIds)
      ? question.correctOptionIds.map((id: any) => optionIds.indexOf(String(id))).filter((at: number) => at >= 0)
      : Array.isArray(question.correct) ? question.correct.slice() : []
    const questionId = String(data.questionId || question.questionId || `Q${this.pushSeq}`)
    const push: FakePush = {
      pushId: `push-${this.pushSeq}`,
      questionId,
      questionIndex: data.questionIndex !== undefined ? Number(data.questionIndex) : this.indexOfQuestion(questionId),
      type: question.type,
      text: question.text || '',
      options,
      optionIds,
      optionImages,
      correct: key.length ? key : null,
      timerSec: null,
      endsAt: null,
      answersOpen: true,
      resultsShown: false,
      revealed: false,
      counts: options.map(() => 0),
      words: {},
      answered: [],
      textAnswers: [],
    }
    if (question.maxChars !== undefined) {
      push.maxChars = question.maxChars
    }
    if (question.maxWords !== undefined) {
      push.maxWords = question.maxWords
    }
    if (data.questionCount !== undefined) {
      push.questionCount = Number(data.questionCount)
    }
    this.current = push
    this.runs.push(push)
    this.setTimer(push, this.timerFrom(data, null))
    return push
  }

  /** set the timer from now; it closes answers when it runs out. paused: only remember the time */
  private setTimer(push: FakePush, timerSec: number | null, paused = false): void {
    this.clearExpiry()
    push.timerSec = timerSec
    push.endsAt = timerSec ? Date.now() + timerSec * 1000 : null
    if (timerSec && !paused && this.options.runTimer !== false) {
      this.expiryTimer = setTimeout(() => {
        this.expiryTimer = null
        this.expireTimer()
      }, timerSec * 1000)
    }
  }

  private stopAnswers(reason: string): void {
    const push = this.current
    if (!push) {
      return
    }
    this.clearExpiry()
    this.stopAnswering()
    push.answersOpen = false
    this.emit({ event: 'ANSWERS_STOPPED', data: { pushId: push.pushId, reason } })
  }

  /** the live question closes for good: it goes to the completed list (B14) */
  private closeCurrent(): void {
    const push = this.current
    if (!push) {
      return
    }
    this.clearExpiry()
    this.stopAnswering()
    push.answersOpen = false
    this.done.push({
      pushId: push.pushId, questionId: push.questionId, questionIndex: push.questionIndex, closedAt: Date.now(),
      total: push.answered.length,
    })
    this.current = null
  }

  /** simulateAnswers: the next connected learner who has not answered does, every everyMs, while answers are open */
  private startAnswering(): void {
    const simulate = this.options.simulateAnswers
    if (!simulate || this.isFollower || this.answerTimer || !this.current || !this.current.answersOpen || this.status !== 'LIVE') {
      return
    }
    const everyMs = simulate !== true && simulate.everyMs ? simulate.everyMs : 1500
    this.answerTimer = setInterval(() => {
      if (this.state !== 'open') {
        return
      }
      const push = this.current
      if (!push || !push.answersOpen || this.status !== 'LIVE') {
        this.stopAnswering()
        return
      }
      const next = this.participants.find(person => person.connected && !push.answered.some(item => item.userId === person.userId))
      if (next) {
        this.submitAnswer(next.userId, this.simulatedAnswer(push))
      }
    }, everyMs)
  }

  /** a plausible answer: one option is the favourite, so a leader shows; words and texts from the demo lists */
  private simulatedAnswer(push: FakePush): { choice?: number[], words?: string[], text?: string } {
    const pick = (count: number) => Math.min(count - 1, Math.floor(this.random() * count))
    if (push.type === 'SINGLE' || push.type === 'MULTI') {
      const size = push.options.length
      if (!size) {
        return { choice: [] }
      }
      const favourite = push.correct && push.correct.length ? push.correct[0] : (push.pushId.length + size) % size
      const first = this.random() < 0.5 ? favourite : pick(size)
      if (push.type === 'SINGLE') {
        return { choice: [first] }
      }
      const second = pick(size)
      return { choice: second === first || this.random() < 0.4 ? [first] : [first, second] }
    }
    if (push.type === 'WORD_CLOUD') {
      const count = 1 + pick(3)
      const words: string[] = []
      for (let i = 0; i < count; i += 1) {
        // the first few words come up more often, so sizes differ
        const word = DEMO_WORDS[pick(this.random() < 0.5 ? 4 : DEMO_WORDS.length)]
        if (words.indexOf(word) < 0) {
          words.push(word)
        }
      }
      return { words }
    }
    return { text: DEMO_TEXTS[pick(DEMO_TEXTS.length)] }
  }

  private stopAnswering(): void {
    if (this.answerTimer) {
      clearInterval(this.answerTimer)
      this.answerTimer = null
    }
  }

  private clearExpiry(): void {
    if (this.expiryTimer) {
      clearTimeout(this.expiryTimer)
      this.expiryTimer = null
    }
  }

  private startAutoJoin(): void {
    const auto = this.options.autoJoin
    if (!auto || this.isFollower || this.autoJoinTimer || this.status !== 'LIVE') {
      return
    }
    const settings: FakeRtsAutoJoin = auto === true ? {} : auto
    const names = settings.names && settings.names.length ? settings.names : DEMO_NAMES
    const max = settings.max || 12
    this.autoJoinTimer = setInterval(() => {
      if (this.state !== 'open' || this.status !== 'LIVE') {
        return
      }
      if (this.autoJoined >= max) {
        this.stopAutoJoin()
        return
      }
      const index = this.autoJoined
      this.autoJoined += 1
      this.addParticipant({ userId: `demo-${index + 1}`, name: names[index % names.length] })
      // every fifth one leaves again, to show the Left chip
      if (index > 0 && index % 5 === 4) {
        this.removeParticipant(`demo-${index}`)
      }
    }, settings.everyMs || 3000)
  }

  private stopAutoJoin(): void {
    if (this.autoJoinTimer) {
      clearInterval(this.autoJoinTimer)
      this.autoJoinTimer = null
    }
  }

  /** a frame to this connection's listeners; a mirror source also posts it to the follower tabs */
  private send(frame: RtsFrame): void {
    if (this.isParticipant && this.state !== 'open') {
      // the room runs while the learner is out; they catch up from SESSION_STATE on the next connect
      return
    }
    this.eventsSubject.next(frame)
    if (this.options.mirror && !this.isFollower) {
      this.postMirror({ kind: 'li-fake-frame', frame })
    }
  }

  /** the mirror's BroadcastChannel; nothing without a mirror or without BroadcastChannel */
  private openMirror(): void {
    const mirror = this.options.mirror
    if (!mirror || this.mirrorChannel) {
      return
    }
    const Channel = typeof BroadcastChannel !== 'undefined' ? BroadcastChannel : null
    if (!Channel || !mirror.channel) {
      return
    }
    try {
      const channel = new Channel(mirror.channel) as any as FakeMirrorChannel
      channel.onmessage = event => this.onMirrorMessage(event && event.data)
      this.mirrorChannel = channel
    } catch {
      this.mirrorChannel = null
    }
  }

  private closeMirror(): void {
    // the source tab is going: its followers pause, as a server does when the coordinator drops
    if (this.mirrorChannel && !this.isFollower && this.passCount > 0) {
      this.postMirror({ kind: 'li-fake-frame', frame: { event: 'COORDINATOR_AWAY', roomId: this.roomId, ts: Date.now(), data: {} } })
    }
    const channel = this.mirrorChannel
    this.mirrorChannel = null
    if (channel) {
      channel.onmessage = null
      try {
        channel.close()
      } catch {
        // already closed
      }
    }
  }

  private postMirror(message: FakeRtsMirrorMessage): void {
    if (this.mirrorChannel) {
      try {
        this.mirrorChannel.postMessage(message)
      } catch {
        // the other tab misses this one; a reconnect brings SESSION_STATE
      }
    }
  }

  /** source: a follower's hello gets the room as it is now; follower: the source's frames are played */
  private onMirrorMessage(message: any): void {
    if (!message || typeof message !== 'object') {
      return
    }
    if (!this.isFollower) {
      if (message.kind === 'li-fake-hello' && this.passCount > 0) {
        this.postMirror({ kind: 'li-fake-frame', frame: this.sessionState() })
      }
      return
    }
    if (message.kind === 'li-fake-frame' && message.frame && typeof message.frame.event === 'string' && this.state === 'open') {
      const frame: RtsFrame = message.frame
      this.deliver(() => {
        if (this.state === 'open') {
          this.eventsSubject.next(frame)
        }
      })
    }
  }

  private deliver(run: () => void): void {
    if (this.options.latencyMs && this.options.latencyMs > 0) {
      this.later(run, this.options.latencyMs)
    } else {
      run()
    }
  }

  private later(run: () => void, ms: number): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer)
      run()
    }, ms)
    this.timers.add(timer)
  }

  private stopTimers(): void {
    this.stopAutoJoin()
    this.stopAnswering()
    this.clearExpiry()
    this.timers.forEach(timer => clearTimeout(timer))
    this.timers.clear()
  }

  private rejectHeld(code: string): void {
    this.held.forEach(pending => pending.reject(new RtsRequestError(code)))
    this.held.clear()
  }

  private nextRequestId(): string {
    this.seq += 1
    return `${this.role === 'PARTICIPANT' ? 'u' : 'pc'}-${this.seq}`
  }
}
