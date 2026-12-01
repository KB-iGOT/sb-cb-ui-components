import { BehaviorSubject, Subject } from 'rxjs'
import { distinctUntilChanged } from 'rxjs/operators'
import {
  LiConnectionState,
  LiPerson,
  LiRole,
  LiRunStatus,
  RTS_CLOSE_NORMAL,
  RTS_STOP_CLOSE_CODES,
  RtsCloseInfo,
  RtsFrame,
} from '../models/li-play.model'
import { RTS_ERROR_CLOSED, RTS_ERROR_NOT_CONNECTED, RTS_ERROR_TIMEOUT, RtsConnection, RtsRequestError } from './rts-connection'

export interface FakeRtsAutoJoin {
  /** a demo learner joins this often once the session is LIVE; default 3000 */
  everyMs?: number
  /** stop after this many; default 12 */
  max?: number
  /** names to use, in order; defaults to a built-in list */
  names?: string[]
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
   * B5: also send coordinator sockets SESSION_STARTED (the RTS doc sends it to participants only; the
   * START_SESSION_RESULT tells the launching socket)
   */
  coordinatorEvents?: boolean
  /** demo mode: learners keep joining after launch (and some leave) */
  autoJoin?: FakeRtsAutoJoin | boolean
}

const DEMO_NAMES = [
  'Anita Sharma', 'Rahul Verma', 'Priya Nair', 'Arjun Mehta', 'Kavya Iyer', 'Rohan Gupta',
  'Sneha Patil', 'Vikram Singh', 'Meera Joshi', 'Aditya Rao', 'Pooja Desai', 'Karan Malhotra',
]

/**
 * A scripted RTS connection that follows the RTS doc's rules without a backend (screens spec §4.4):
 * every connect counts a new pass and sends SESSION_STATE; START_SESSION and END_SESSION are answered;
 * emit() and simulateClose() drive the rest. Swap it in with LI_RTS_CONNECTION_FACTORY.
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
  /** one per connect and reconnect */
  passCount = 0
  /** every request sent, LEAVE included */
  readonly sent: { event: string, requestId: string, data: any }[] = []

  status: LiRunStatus
  participants: LiPerson[]
  readonly roomId: string

  private seq = 0
  private autoJoinTimer: any = null
  private autoJoined = 0
  private readonly timers = new Set<any>()
  private readonly held = new Map<string, { resolve: (frame: RtsFrame) => void, reject: (error: RtsRequestError) => void }>()

  constructor(private readonly options: FakeRtsOptions = {}) {
    this.role = options.role || 'COORDINATOR'
    this.roomId = options.roomId || 'room-fake'
    this.status = options.status || 'WAITING'
    this.participants = (options.participants || []).map(person => ({ ...person }))
  }

  get state(): LiConnectionState {
    return this.stateSubject.value
  }

  /** who is connected right now */
  get connected(): number {
    return this.participants.filter(person => person.connected).length
  }

  connect(rtsCode: string): void {
    this.rtsCode = rtsCode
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
    this.stopTimers()
    this.rejectHeld(RTS_ERROR_CLOSED)
    if (this.state !== 'idle') {
      this.stateSubject.next('closed')
    }
  }

  /** send any server frame as it is (ts and roomId filled in) */
  emit(frame: RtsFrame): void {
    this.eventsSubject.next({ roomId: this.roomId, ts: Date.now(), ...frame })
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

  /** the full state, as sent after every connect */
  sessionState(): RtsFrame {
    return {
      event: 'SESSION_STATE',
      roomId: this.roomId,
      ts: Date.now(),
      data: {
        role: this.role,
        status: this.status,
        roomId: this.roomId,
        connected: this.connected,
        participants: this.participants.map(person => ({ ...person })),
        currentPush: null,
      },
    }
  }

  private open(): void {
    this.stateSubject.next(this.passCount > 0 ? 'reconnecting' : 'connecting')
    this.deliver(() => {
      this.passCount += 1
      this.stateSubject.next('open')
      this.eventsSubject.next(this.sessionState())
      this.startAutoJoin()
    })
  }

  private answer(event: string, requestId: string, data: any): void {
    const pending = this.held.get(requestId)
    this.held.delete(requestId)
    const code = this.options.failWith && this.options.failWith[event]
    if (code) {
      const failed: RtsFrame = {
        event: `${event}_RESULT`, requestId, roomId: this.roomId, ts: Date.now(),
        status: 'ERROR', error: { code, message: code },
      }
      this.eventsSubject.next(failed)
      if (pending) {
        pending.reject(new RtsRequestError(code, code, failed))
      }
      return
    }
    let result: any = {}
    if (event === 'START_SESSION') {
      this.status = 'LIVE'
      result = { status: 'LIVE' }
    } else if (event === 'END_SESSION') {
      this.status = 'ENDED'
      result = { pushed: 0, participants: this.participants.length }
    }
    const reply: RtsFrame = { event: `${event}_RESULT`, requestId, roomId: this.roomId, ts: Date.now(), status: 'OK', data: result }
    this.eventsSubject.next(reply)
    if (pending) {
      pending.resolve(reply)
    }
    if (event === 'START_SESSION') {
      if (this.options.coordinatorEvents) {
        this.emit({ event: 'SESSION_STARTED', data: { status: 'LIVE' } })
      }
      this.startAutoJoin()
    } else if (event === 'END_SESSION') {
      this.emit({ event: 'SESSION_ENDED', data: { reason: 'COORDINATOR_ENDED' } })
      this.simulateClose(RTS_CLOSE_NORMAL)
    }
  }

  private startAutoJoin(): void {
    const auto = this.options.autoJoin
    if (!auto || this.autoJoinTimer || this.status !== 'LIVE') {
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
