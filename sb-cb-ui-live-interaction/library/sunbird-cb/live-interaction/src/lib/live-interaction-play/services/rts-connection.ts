import { BehaviorSubject, Observable, Subject, Subscription } from 'rxjs'
import { distinctUntilChanged, take } from 'rxjs/operators'
import {
  LiConnectionState,
  LiRole,
  RTS_CLOSE_ABNORMAL,
  RTS_CLOSE_NORMAL,
  RTS_STOP_CLOSE_CODES,
  RtsCloseInfo,
  RtsFrame,
  RtsJoinResult,
} from '../models/li-play.model'
import { LiPlayConfig, LiPlayHost, LiRtsConnectionDeps } from '../tokens/li-play.tokens'
import { liJoinRefusal } from './li-learner-screen'
import { liQuerySocketUrl } from './li-room-key'

/**
 * One RTS connection (runtime spec §3, §6): a new join pass for every connect, the socket, request / reply matching
 * by requestId and the reconnect policy. A container owns one; it is never shared or provided at root.
 */
export interface RtsConnection {
  /** every frame the server sends, in order, replies included */
  readonly events$: Observable<RtsFrame>
  readonly state$: Observable<LiConnectionState>
  /** each socket close, with what happens next */
  readonly closed$: Observable<RtsCloseInfo>
  /** from the last join */
  readonly role: LiRole | null
  /**
   * join with the code, then open the socket. join: a pass the caller already has (e.g. from the coordinator's LAUNCH
   * validate), used for the first socket only; reconnects ask for a new one.
   */
  connect(rtsCode: string, join?: RtsJoinResult | null): void
  /** send a request; resolves with its OK _RESULT, rejects with RtsRequestError (ERROR, TIMEOUT, NOT_CONNECTED, CLOSED) */
  request<T = any>(event: string, data?: any): Promise<RtsFrame<T>>
  /** reconnect after giving up (the Retry button) */
  retry(): void
  /** send LEAVE (confirmed exit), then close */
  leave(): void
  /** close for good, no reconnect */
  close(): void
}

export const RTS_ERROR_TIMEOUT = 'TIMEOUT'
export const RTS_ERROR_NOT_CONNECTED = 'NOT_CONNECTED'
export const RTS_ERROR_CLOSED = 'CLOSED'

/** Why a request failed: the server's error.code (NOT_LIVE, FORBIDDEN, …), or TIMEOUT / NOT_CONNECTED / CLOSED */
export class RtsRequestError extends Error {
  constructor(readonly code: string, message?: string, readonly frame?: RtsFrame) {
    super(message || `RTS request failed: ${code}`)
    this.name = 'RtsRequestError'
  }
}

/** The part of WebSocket the connection uses, so tests can hand in a mock */
export interface WebSocketLike {
  onopen: ((event: any) => void) | null
  onmessage: ((event: { data: any }) => void) | null
  onclose: ((event: { code: number, reason?: string }) => void) | null
  onerror: ((event: any) => void) | null
  send(data: string): void
  close(code?: number, reason?: string): void
}

export interface RtsSocketOptions {
  webSocketFactory?: (url: string) => WebSocketLike
  /** the page's location, for a socket on the page's own host */
  location?: { protocol: string, host: string } | null
  /** query mode: the screen's role and view, and the signed-in user (see LiRtsConnectionDeps) */
  role?: LiRole
  view?: 'DECK' | 'STAGE'
  user?: () => { userId: string, name?: string } | null
  /** where the browser's online / offline events come from; the window by default, null for none */
  network?: LiNetworkEvents | null
}

/** the browser's online / offline events (the window) */
export interface LiNetworkEvents {
  addEventListener(type: 'online' | 'offline', listener: () => void): void
  removeEventListener(type: 'online' | 'offline', listener: () => void): void
}

function defaultNetwork(): LiNetworkEvents | null {
  return typeof window !== 'undefined' && typeof window.addEventListener === 'function' ? window : null
}

/** a socket path or URL as a ws(s) URL: an absolute one as it is, a relative one on the page's host */
function liAbsoluteSocketUrl(url: string, location?: { protocol: string, host: string } | null): string {
  if (/^wss?:\/\//i.test(url)) {
    return url
  }
  if (/^https?:\/\//i.test(url)) {
    return url.replace(/^http/i, 'ws')
  }
  const host = location && location.host ? location.host : 'localhost'
  const scheme = location && location.protocol === 'https:' ? 'wss' : 'ws'
  return `${scheme}://${host}${url.charAt(0) === '/' ? '' : '/'}${url}`
}

/**
 * The socket URL: the join result's socketUrl, else its wsUrl (relative: on the page's host), else the configured one,
 * else wss://<page host>/rts/ws
 */
export function liSocketUrl(configured: string, join?: RtsJoinResult | null,
                            location?: { protocol: string, host: string } | null): string {
  if (join && join.socketUrl) {
    return join.socketUrl
  }
  if (join && join.wsUrl) {
    return liAbsoluteSocketUrl(join.wsUrl, location)
  }
  if (configured) {
    return configured
  }
  if (location && location.host) {
    return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/rts/ws`
  }
  return 'ws://localhost/rts/ws'
}

export function liSocketUrlWithPass(url: string, pass: string): string {
  return `${url}${url.indexOf('?') >= 0 ? '&' : '?'}pass=${encodeURIComponent(pass)}`
}

/** true for a _RESULT (or an ERROR frame) that reports a failure */
export function isRtsErrorFrame(frame: RtsFrame): boolean {
  if (frame.event === 'ERROR') {
    return true
  }
  const status = frame.status || (frame.data && frame.data.status)
  return status === 'ERROR'
}

/** The error a failed reply carries */
export function rtsFrameError(frame: RtsFrame): { code: string, message: string } {
  const data = frame.data || {}
  const error = frame.error || data.error || {}
  return {
    code: error.code || data.code || 'ERROR',
    message: error.message || data.message || '',
  }
}

interface PendingRequest {
  resolve: (frame: RtsFrame) => void
  reject: (error: RtsRequestError) => void
  timer: any
}

function defaultLocation(): { protocol: string, host: string } | null {
  return typeof location !== 'undefined' ? { protocol: location.protocol, host: location.host } : null
}

/** The real socket */
export class RtsSocketConnection implements RtsConnection {
  private readonly eventsSubject = new Subject<RtsFrame>()
  private readonly stateSubject = new BehaviorSubject<LiConnectionState>('idle')
  private readonly closedSubject = new Subject<RtsCloseInfo>()

  readonly events$ = this.eventsSubject.asObservable()
  readonly state$ = this.stateSubject.asObservable().pipe(distinctUntilChanged())
  readonly closed$ = this.closedSubject.asObservable()

  role: LiRole | null = null
  /** passes asked for so far: one per connect and reconnect */
  passCount = 0

  private rtsCode: string | null = null
  /** a pass handed to connect, for the next attempt only */
  private firstJoin: RtsJoinResult | null = null
  private socket: WebSocketLike | null = null
  private joinSub: Subscription | null = null
  private retryTimer: any = null
  /** failed attempts since the last SESSION_STATE */
  private failures = 0
  /** closed by the client or by a stop code: nothing reconnects until connect / retry */
  private stopped = false
  /** the run is over (SESSION_ENDED / END_SESSION_RESULT seen): the next close does not reconnect */
  private runEnded = false
  private seq = 0
  private readonly pending = new Map<string, PendingRequest>()
  private heartbeatTimer: any = null
  /** heartbeats since the last frame from the server */
  private silentBeats = 0
  private network: LiNetworkEvents | null = null
  /** the browser went offline: the socket is dropped and the reconnect waits for the network (or its backoff) */
  private readonly onOffline = () => this.dropForNetwork()
  /** back online: a waiting reconnect goes now */
  private readonly onOnline = () => this.reconnectNow()

  constructor(
    private readonly host: Pick<LiPlayHost, 'join'>,
    private readonly config: LiPlayConfig,
    private readonly options: RtsSocketOptions = {},
  ) {
    this.role = options.role || null
  }

  get state(): LiConnectionState {
    return this.stateSubject.value
  }

  connect(rtsCode: string, join?: RtsJoinResult | null): void {
    this.rtsCode = rtsCode
    this.firstJoin = join && join.pass ? join : null
    this.listenToNetwork()
    this.restart()
  }

  retry(): void {
    if (this.rtsCode) {
      this.listenToNetwork()
      this.restart()
    }
  }

  request<T = any>(event: string, data?: any): Promise<RtsFrame<T>> {
    const socket = this.socket
    if (!socket || this.state !== 'open') {
      return Promise.reject(new RtsRequestError(RTS_ERROR_NOT_CONNECTED))
    }
    const requestId = this.nextRequestId()
    return new Promise<RtsFrame<T>>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.delete(requestId)) {
          reject(new RtsRequestError(RTS_ERROR_TIMEOUT))
        }
      }, this.config.requestTimeoutMs)
      this.pending.set(requestId, { resolve, reject, timer })
      try {
        socket.send(JSON.stringify({ event, requestId, data: data === undefined ? {} : data }))
      } catch {
        clearTimeout(timer)
        this.pending.delete(requestId)
        reject(new RtsRequestError(RTS_ERROR_NOT_CONNECTED))
      }
    })
  }

  leave(): void {
    if (this.socket && this.state === 'open') {
      try {
        this.socket.send(JSON.stringify({ event: 'LEAVE', requestId: this.nextRequestId(), data: {} }))
      } catch {
        // closing anyway
      }
    }
    this.close()
  }

  close(): void {
    this.stopped = true
    this.unlistenToNetwork()
    this.stopHeartbeat()
    this.clearRetry()
    this.cancelJoin()
    this.rejectAll(RTS_ERROR_CLOSED)
    const socket = this.socket
    this.socket = null
    if (socket) {
      this.detach(socket)
      try {
        socket.close(RTS_CLOSE_NORMAL)
      } catch {
        // already closed
      }
    }
    if (this.state !== 'idle') {
      this.stateSubject.next('closed')
    }
  }

  private restart(): void {
    this.stopped = false
    this.runEnded = false
    this.failures = 0
    this.clearRetry()
    this.open()
  }

  /** one attempt: a new pass, then the socket; in query mode the socket at once */
  private open(): void {
    this.cancelJoin()
    this.dropSocket()
    this.stateSubject.next(this.failures > 0 ? 'reconnecting' : 'connecting')
    if (this.config.socketMode === 'query') {
      this.openQuerySocket()
      return
    }
    const given = this.firstJoin
    this.firstJoin = null
    if (given) {
      this.passCount += 1
      this.role = given.role || this.role
      this.openSocket(given)
      return
    }
    let joined = false
    const who = { role: this.options.role, view: this.options.view || (this.options.role ? 'DECK' as const : undefined) }
    this.joinSub = this.host.join(this.rtsCode as string, who).pipe(take(1)).subscribe({
      next: result => {
        joined = true
        this.joinSub = null
        if (!this.stopped) {
          this.passCount += 1
          this.role = (result && result.role) || this.role
          this.openSocket(result)
        }
      },
      error: error => {
        this.joinSub = null
        if (this.stopped) {
          return
        }
        // the run is over: another validate would be refused the same way
        if (liJoinRefusal(error) === 'ENDED') {
          this.endRun(RTS_CLOSE_NORMAL)
          return
        }
        this.onAttemptFailed(RTS_CLOSE_ABNORMAL)
      },
      complete: () => {
        if (!joined && !this.stopped) {
          this.joinSub = null
          this.onAttemptFailed(RTS_CLOSE_ABNORMAL)
        }
      },
    })
  }

  /**
   * Query mode (RTS protocol §1.3): the room key (the connect code), the signed-in user and the screen's role in the
   * socket URL; no pass. Without a user there is nothing to connect as: the attempt fails (and retries, then gives up).
   */
  private openQuerySocket(): void {
    const user = this.options.user ? this.options.user() : null
    if (!user || !user.userId || !this.rtsCode) {
      this.onAttemptFailed(RTS_CLOSE_ABNORMAL)
      return
    }
    const location = this.options.location !== undefined ? this.options.location : defaultLocation()
    const base = liSocketUrl(this.config.socketUrl, null, location)
    this.attachSocket(liQuerySocketUrl(base, {
      roomKey: this.rtsCode,
      userId: user.userId,
      name: user.name,
      role: this.options.role || 'PARTICIPANT',
      view: this.options.view,
    }))
  }

  private openSocket(join: RtsJoinResult): void {
    if (!join || !join.pass) {
      this.onAttemptFailed(RTS_CLOSE_ABNORMAL)
      return
    }
    const location = this.options.location !== undefined ? this.options.location : defaultLocation()
    this.attachSocket(liSocketUrlWithPass(liSocketUrl(this.config.socketUrl, join, location), join.pass))
  }

  /** open the socket at this URL and follow it */
  private attachSocket(url: string): void {
    const factory = this.options.webSocketFactory || ((target: string) => new WebSocket(target) as any as WebSocketLike)
    let socket: WebSocketLike
    try {
      socket = factory(url)
    } catch {
      this.onAttemptFailed(RTS_CLOSE_ABNORMAL)
      return
    }
    this.socket = socket
    socket.onopen = () => {
      if (this.socket === socket) {
        this.stateSubject.next('open')
        this.startHeartbeat()
      }
    }
    socket.onmessage = event => {
      if (this.socket === socket) {
        this.silentBeats = 0
        this.onMessage(event && event.data)
      }
    }
    socket.onclose = event => {
      if (this.socket === socket) {
        this.socket = null
        this.stopHeartbeat()
        this.onSocketClosed(event && typeof event.code === 'number' ? event.code : RTS_CLOSE_ABNORMAL)
      }
    }
    // a close always follows an error
    socket.onerror = () => undefined
  }

  private onMessage(raw: any): void {
    let frame: RtsFrame
    try {
      frame = typeof raw === 'string' ? JSON.parse(raw) : raw
    } catch {
      return
    }
    if (!frame || typeof frame.event !== 'string') {
      return
    }
    if (frame.event === 'SESSION_STATE') {
      // a full connect: the next drop starts the backoff from the beginning
      this.failures = 0
    }
    if (frame.event === 'SESSION_ENDED' || (frame.event === 'END_SESSION_RESULT' && !isRtsErrorFrame(frame))) {
      this.runEnded = true
    }
    this.eventsSubject.next(frame)
    this.settle(frame)
  }

  /** a reply settles the request with its requestId */
  private settle(frame: RtsFrame): void {
    if (!frame.requestId || !(frame.event === 'ERROR' || /_RESULT$/.test(frame.event))) {
      return
    }
    const pending = this.pending.get(frame.requestId)
    if (!pending) {
      return
    }
    this.pending.delete(frame.requestId)
    clearTimeout(pending.timer)
    if (isRtsErrorFrame(frame)) {
      const error = rtsFrameError(frame)
      pending.reject(new RtsRequestError(error.code, error.message, frame))
    } else {
      pending.resolve(frame)
    }
  }

  private onSocketClosed(code: number): void {
    this.rejectAll(RTS_ERROR_CLOSED)
    if (this.stopped) {
      this.stateSubject.next('closed')
      return
    }
    if (this.runEnded) {
      this.endRun(code)
      return
    }
    if (RTS_STOP_CLOSE_CODES.indexOf(code) >= 0) {
      this.stopped = true
      this.stateSubject.next('closed')
      this.closedSubject.next({ code, willRetry: false, gaveUp: false })
      return
    }
    this.onAttemptFailed(code)
  }

  /** the run is over: stop for good (no backoff, no new validate) and say so */
  private endRun(code: number): void {
    this.runEnded = true
    this.close()
    this.closedSubject.next({ code, willRetry: false, gaveUp: false, ended: true })
  }

  private onAttemptFailed(code: number): void {
    const { delaysMs, attempts } = this.config.reconnect
    if (this.failures >= attempts) {
      this.stateSubject.next('closed')
      this.closedSubject.next({ code, willRetry: false, gaveUp: true })
      return
    }
    const delay = delaysMs.length ? delaysMs[Math.min(this.failures, delaysMs.length - 1)] : 1000
    this.failures += 1
    this.stateSubject.next('reconnecting')
    this.closedSubject.next({ code, willRetry: true, gaveUp: false })
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      if (!this.stopped) {
        this.open()
      }
    }, delay)
  }

  /** PING on every beat; two beats with nothing back and the socket counts as dropped */
  private startHeartbeat(): void {
    this.stopHeartbeat()
    const every = this.config.heartbeatMs
    if (!every || every <= 0) {
      return
    }
    this.silentBeats = 0
    const beat = () => {
      this.heartbeatTimer = null
      const socket = this.socket
      if (!socket || this.stopped || this.state !== 'open') {
        return
      }
      if (this.silentBeats >= 2) {
        this.dropForNetwork()
        return
      }
      this.silentBeats += 1
      try {
        socket.send(JSON.stringify({ event: 'PING', requestId: this.nextRequestId() }))
      } catch {
        // the close (or the next beat) handles it
      }
      this.heartbeatTimer = setTimeout(beat, every)
    }
    this.heartbeatTimer = setTimeout(beat, every)
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearTimeout(this.heartbeatTimer)
      this.heartbeatTimer = null
    }
  }

  /**
   * The network is gone (the browser says offline, or the heartbeat heard nothing): the socket is dropped at once, so
   * the screens show Reconnecting instead of LIVE, and the usual backoff runs. Nothing to do while already waiting.
   */
  private dropForNetwork(): void {
    if (this.stopped || !this.rtsCode || this.retryTimer || this.state === 'closed' || this.state === 'idle') {
      return
    }
    this.stopHeartbeat()
    this.cancelJoin()
    this.dropSocket()
    this.rejectAll(RTS_ERROR_CLOSED)
    this.onAttemptFailed(RTS_CLOSE_ABNORMAL)
  }

  /** back online while a reconnect waits: try now instead of at the end of the backoff */
  private reconnectNow(): void {
    if (this.stopped || !this.retryTimer) {
      return
    }
    this.clearRetry()
    this.open()
  }

  private listenToNetwork(): void {
    if (this.network) {
      return
    }
    const network = this.options.network !== undefined ? this.options.network : defaultNetwork()
    if (network) {
      network.addEventListener('offline', this.onOffline)
      network.addEventListener('online', this.onOnline)
      this.network = network
    }
  }

  private unlistenToNetwork(): void {
    if (this.network) {
      this.network.removeEventListener('offline', this.onOffline)
      this.network.removeEventListener('online', this.onOnline)
      this.network = null
    }
  }

  private nextRequestId(): string {
    this.seq += 1
    return `${this.role === 'PARTICIPANT' ? 'u' : 'pc'}-${this.seq}`
  }

  private rejectAll(code: string): void {
    this.pending.forEach(pending => {
      clearTimeout(pending.timer)
      pending.reject(new RtsRequestError(code))
    })
    this.pending.clear()
  }

  private clearRetry(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer)
      this.retryTimer = null
    }
  }

  private cancelJoin(): void {
    if (this.joinSub) {
      this.joinSub.unsubscribe()
      this.joinSub = null
    }
  }

  private dropSocket(): void {
    this.stopHeartbeat()
    const socket = this.socket
    this.socket = null
    if (socket) {
      this.detach(socket)
      try {
        socket.close(RTS_CLOSE_NORMAL)
      } catch {
        // already closed
      }
    }
  }

  private detach(socket: WebSocketLike): void {
    socket.onopen = null
    socket.onmessage = null
    socket.onclose = null
    socket.onerror = null
  }
}

/** The default LI_RTS_CONNECTION_FACTORY: the real socket, in the config's socketMode */
export function liSocketConnectionFactory(deps: LiRtsConnectionDeps): RtsConnection {
  return new RtsSocketConnection(deps.host, deps.config, { role: deps.role, view: deps.view, user: deps.user })
}
