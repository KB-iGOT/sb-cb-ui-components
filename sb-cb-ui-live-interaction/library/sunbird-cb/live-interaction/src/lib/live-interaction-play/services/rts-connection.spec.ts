import { Observable, of, throwError } from 'rxjs'
import { map } from 'rxjs/operators'
import { liJoinResultFrom } from './li-validate'
import { LiConnectionState, RtsCloseInfo, RtsFrame, RtsJoinResult } from '../models/li-play.model'
import { LiPlayHost, resolveLiPlayConfig } from '../tokens/li-play.tokens'
import {
  RTS_ERROR_CLOSED,
  RTS_ERROR_NOT_CONNECTED,
  RTS_ERROR_TIMEOUT,
  RtsRequestError,
  RtsSocketConnection,
  WebSocketLike,
  liSocketConnectionFactory,
  liSocketUrl,
  liSocketUrlWithPass,
} from './rts-connection'

class MockSocket implements WebSocketLike {
  onopen: ((event: any) => void) | null = null
  onmessage: ((event: { data: any }) => void) | null = null
  onclose: ((event: { code: number }) => void) | null = null
  onerror: ((event: any) => void) | null = null
  readonly sent: any[] = []
  closedWith: number | null = null

  constructor(readonly url: string) { }

  send(data: string): void {
    this.sent.push(JSON.parse(data))
  }

  close(code?: number): void {
    this.closedWith = code === undefined ? null : code
  }

  open(): void {
    if (this.onopen) {
      this.onopen({})
    }
  }

  receive(frame: RtsFrame | string): void {
    if (this.onmessage) {
      this.onmessage({ data: typeof frame === 'string' ? frame : JSON.stringify(frame) })
    }
  }

  drop(code: number): void {
    if (this.onclose) {
      this.onclose({ code })
    }
  }
}

describe('RtsSocketConnection', () => {
  let sockets: MockSocket[]
  let passes: number
  let joinResult: () => Observable<RtsJoinResult>
  let host: LiPlayHost
  let connection: RtsSocketConnection
  let states: LiConnectionState[]
  let closes: RtsCloseInfo[]
  let frames: RtsFrame[]

  const sessionState: RtsFrame = { event: 'SESSION_STATE', roomId: 'r1', ts: 1, data: { status: 'WAITING', participants: [] } }

  function last(): MockSocket {
    return sockets[sockets.length - 1]
  }

  /** the socket opens and the first frame arrives */
  function openLast(): MockSocket {
    const socket = last()
    socket.open()
    socket.receive(sessionState)
    return socket
  }

  beforeEach(() => {
    jest.useFakeTimers()
    sockets = []
    passes = 0
    joinResult = () => of({ pass: `pass-${++passes}`, role: 'COORDINATOR' })
    host = {
      getQuestionGroup: jest.fn(),
      getRtsCode: jest.fn(),
      getQrImageUrl: jest.fn(),
      join: jest.fn(() => joinResult()),
    }
    connection = new RtsSocketConnection(host, resolveLiPlayConfig({ socketUrl: 'wss://example.test/rts/ws' }), {
      webSocketFactory: url => {
        const socket = new MockSocket(url)
        sockets.push(socket)
        return socket
      },
    })
    states = []
    closes = []
    frames = []
    connection.state$.subscribe(state => states.push(state))
    connection.closed$.subscribe(info => closes.push(info))
    connection.events$.subscribe(frame => frames.push(frame))
  })

  afterEach(() => {
    connection.close()
    jest.useRealTimers()
  })

  it('joins with the code, then opens the socket with the pass', () => {
    connection.connect('ABC123')
    expect((host.join as jest.Mock).mock.calls[0][0]).toBe('ABC123')
    expect(last().url).toBe('wss://example.test/rts/ws?pass=pass-1')
    expect(connection.state).toBe('connecting')
    openLast()
    expect(connection.state).toBe('open')
    expect(connection.role).toBe('COORDINATOR')
    expect(frames.map(frame => frame.event)).toEqual(['SESSION_STATE'])
    expect(states).toEqual(['idle', 'connecting', 'open'])
  })

  it('ignores frames that are not JSON or have no event', () => {
    connection.connect('ABC123')
    const socket = openLast()
    socket.receive('not json')
    socket.receive(JSON.stringify({ data: {} }))
    expect(frames.length).toBe(1)
  })

  it('gets a new pass for every reconnect', () => {
    connection.connect('ABC123')
    openLast().drop(1006)
    expect(connection.state).toBe('reconnecting')
    expect(closes).toEqual([{ code: 1006, willRetry: true, gaveUp: false }])
    jest.advanceTimersByTime(1000)
    expect(host.join).toHaveBeenCalledTimes(2)
    expect(last().url).toBe('wss://example.test/rts/ws?pass=pass-2')
    openLast()
    expect(connection.state).toBe('open')
    expect(connection.passCount).toBe(2)
  })

  it('backs off 1, 2, 4, 8, 16, 30 s over 6 attempts, then gives up', () => {
    connection.connect('ABC123')
    openLast().drop(1006)
    const delays = [1000, 2000, 4000, 8000, 16000, 30000]
    delays.forEach((delay, attempt) => {
      jest.advanceTimersByTime(delay - 1)
      expect(host.join).toHaveBeenCalledTimes(attempt + 1)
      jest.advanceTimersByTime(1)
      expect(host.join).toHaveBeenCalledTimes(attempt + 2)
      // the socket fails before it opens
      last().drop(1006)
    })
    expect(connection.state).toBe('closed')
    expect(closes[closes.length - 1]).toEqual({ code: 1006, willRetry: false, gaveUp: true })
    jest.advanceTimersByTime(120000)
    expect(host.join).toHaveBeenCalledTimes(7)
  })

  it('counts a failed join as a failed attempt', () => {
    joinResult = () => throwError(() => new Error('403'))
    connection.connect('ABC123')
    expect(connection.state).toBe('reconnecting')
    jest.advanceTimersByTime(1000)
    expect(host.join).toHaveBeenCalledTimes(2)
    expect(sockets.length).toBe(0)
  })

  it.each(['RTS_RUN_ENDED', 'RTS_BATCH_CLOSED'])('stops for good when validate says %s: no retry, the run is ended', code => {
    joinResult = () => throwError({ status: 409, error: { params: { err: code } } })
    connection.connect('ABC123')
    expect(connection.state).toBe('closed')
    expect(closes).toEqual([{ code: 1000, willRetry: false, gaveUp: false, ended: true }])
    jest.advanceTimersByTime(120000)
    expect(host.join).toHaveBeenCalledTimes(1)
    expect(sockets.length).toBe(0)
  })

  it.each(['RTS_RUN_ENDED', 'RTS_BATCH_CLOSED'])('stops for good when connect answers 200 with liveStatus %s: no socket, no retry', liveStatus => {
    joinResult = () => of({ result: { liveStatus, message: 'Ended' } }).pipe(map(body => liJoinResultFrom(body)))
    connection.connect('ABC123')
    expect(connection.state).toBe('closed')
    expect(closes).toEqual([{ code: 1000, willRetry: false, gaveUp: false, ended: true }])
    jest.advanceTimersByTime(120000)
    expect(host.join).toHaveBeenCalledTimes(1)
    expect(sockets.length).toBe(0)
  })

  it.each(['SESSION_ENDED', 'END_SESSION_RESULT'])('does not reconnect once %s arrived, whatever the close code', event => {
    connection.connect('ABC123')
    const socket = openLast()
    socket.receive({ event, roomId: 'r1', ts: 2, data: {} })
    socket.drop(1006)
    expect(connection.state).toBe('closed')
    expect(closes).toEqual([{ code: 1006, willRetry: false, gaveUp: false, ended: true }])
    jest.advanceTimersByTime(120000)
    expect(host.join).toHaveBeenCalledTimes(1)
  })

  it('still reconnects after a refused END_SESSION', () => {
    connection.connect('ABC123')
    const socket = openLast()
    socket.receive({ event: 'END_SESSION_RESULT', roomId: 'r1', ts: 2, data: { status: 'ERROR', error: { code: 'FORBIDDEN' } } })
    socket.drop(1006)
    expect(closes).toEqual([{ code: 1006, willRetry: true, gaveUp: false }])
  })

  it('connects again after a manual retry once the run ended', () => {
    connection.connect('ABC123')
    const socket = openLast()
    socket.receive({ event: 'SESSION_ENDED', roomId: 'r1', ts: 2, data: {} })
    socket.drop(1006)
    connection.retry()
    expect(host.join).toHaveBeenCalledTimes(2)
    openLast().drop(1006)
    expect(closes[closes.length - 1]).toEqual({ code: 1006, willRetry: true, gaveUp: false })
  })

  it('starts the backoff again after a full connect', () => {
    connection.connect('ABC123')
    openLast().drop(1006)
    jest.advanceTimersByTime(1000)
    last().drop(1006)
    jest.advanceTimersByTime(2000)
    openLast().drop(1006)
    jest.advanceTimersByTime(1000)
    expect(host.join).toHaveBeenCalledTimes(4)
  })

  it.each([1000, 4429])('stops on close %i without reconnecting', code => {
    connection.connect('ABC123')
    openLast().drop(code)
    expect(connection.state).toBe('closed')
    expect(closes).toEqual([{ code, willRetry: false, gaveUp: false }])
    jest.advanceTimersByTime(60000)
    expect(host.join).toHaveBeenCalledTimes(1)
  })

  it('sends PING while open; two silent beats and the socket counts as dropped', () => {
    connection.connect('ABC123')
    const socket = openLast()
    jest.advanceTimersByTime(15000)
    expect(socket.sent.map(frame => frame.event)).toEqual(['PING'])
    // anything from the server keeps it alive
    socket.receive({ event: 'PONG', ts: 2, data: {} })
    jest.advanceTimersByTime(15000)
    jest.advanceTimersByTime(15000)
    expect(connection.state).toBe('open')
    jest.advanceTimersByTime(15000)
    expect(connection.state).toBe('reconnecting')
    expect(socket.closedWith).toBe(1000)
    expect(closes).toEqual([{ code: 1006, willRetry: true, gaveUp: false }])
  })

  it('no heartbeat with heartbeatMs 0', () => {
    const quiet = new RtsSocketConnection(host, resolveLiPlayConfig({ socketUrl: 'wss://example.test/rts/ws', heartbeatMs: 0 }), {
      webSocketFactory: url => {
        const socket = new MockSocket(url)
        sockets.push(socket)
        return socket
      },
      network: null,
    })
    quiet.connect('ABC123')
    const socket = openLast()
    jest.advanceTimersByTime(120000)
    expect(socket.sent).toEqual([])
    expect(quiet.state).toBe('open')
    quiet.close()
  })

  it('the browser going offline drops the socket at once; back online, the reconnect goes now', () => {
    connection.connect('ABC123')
    const socket = openLast()
    window.dispatchEvent(new Event('offline'))
    expect(connection.state).toBe('reconnecting')
    expect(socket.closedWith).toBe(1000)
    // a second offline while waiting changes nothing
    window.dispatchEvent(new Event('offline'))
    expect(closes.length).toBe(1)
    window.dispatchEvent(new Event('online'))
    expect(host.join).toHaveBeenCalledTimes(2)
    openLast()
    expect(connection.state).toBe('open')
  })

  it('stops listening to the network once closed', () => {
    connection.connect('ABC123')
    openLast()
    connection.close()
    window.dispatchEvent(new Event('offline'))
    window.dispatchEvent(new Event('online'))
    expect(host.join).toHaveBeenCalledTimes(1)
    expect(connection.state).toBe('closed')
  })

  it.each([1001, 1006, 1008, 1011, 4401])('reconnects on close %i', code => {
    connection.connect('ABC123')
    openLast().drop(code)
    jest.advanceTimersByTime(1000)
    expect(host.join).toHaveBeenCalledTimes(2)
  })

  it('reconnects on Retry after giving up', () => {
    connection.connect('ABC123')
    openLast().drop(1006)
    for (const delay of [1000, 2000, 4000, 8000, 16000, 30000]) {
      jest.advanceTimersByTime(delay)
      last().drop(1006)
    }
    expect(connection.state).toBe('closed')
    connection.retry()
    expect(connection.state).toBe('connecting')
    expect(host.join).toHaveBeenCalledTimes(8)
    openLast()
    expect(connection.state).toBe('open')
  })

  describe('requests', () => {
    let socket: MockSocket

    beforeEach(() => {
      connection.connect('ABC123')
      socket = openLast()
    })

    it('sends the event with a requestId and resolves with the matching _RESULT', async () => {
      const reply = connection.request('START_SESSION')
      expect(socket.sent).toEqual([{ event: 'START_SESSION', requestId: 'pc-1', data: {} }])
      socket.receive({ event: 'START_SESSION_RESULT', requestId: 'other', status: 'OK' })
      socket.receive({ event: 'START_SESSION_RESULT', requestId: 'pc-1', status: 'OK', data: { status: 'LIVE' } })
      await expect(reply).resolves.toEqual(expect.objectContaining({ requestId: 'pc-1', data: { status: 'LIVE' } }))
      expect(frames.map(frame => frame.event)).toContain('START_SESSION_RESULT')
    })

    it('rejects with the server code on an ERROR reply', async () => {
      const reply = connection.request('START_SESSION', { x: 1 })
      socket.receive({ event: 'START_SESSION_RESULT', requestId: 'pc-1', status: 'ERROR', error: { code: 'FORBIDDEN', message: 'no' } })
      await expect(reply).rejects.toEqual(expect.objectContaining({ code: 'FORBIDDEN', message: 'no' }))
    })

    it('rejects on an ERROR event with its requestId', async () => {
      const reply = connection.request('PUSH_QUESTION')
      socket.receive({ event: 'ERROR', requestId: 'pc-1', data: { code: 'NOT_LIVE' } })
      await expect(reply).rejects.toEqual(expect.objectContaining({ code: 'NOT_LIVE' }))
    })

    it('times out after 10 s', async () => {
      const reply = connection.request('START_SESSION')
      jest.advanceTimersByTime(9999)
      let settled = false
      reply.catch(() => { settled = true })
      await Promise.resolve()
      expect(settled).toBe(false)
      jest.advanceTimersByTime(1)
      await expect(reply).rejects.toEqual(expect.objectContaining({ code: RTS_ERROR_TIMEOUT }))
      // a late reply is ignored
      socket.receive({ event: 'START_SESSION_RESULT', requestId: 'pc-1', status: 'OK' })
    })

    it('rejects pending requests when the socket closes', async () => {
      const reply = connection.request('START_SESSION')
      socket.drop(1006)
      await expect(reply).rejects.toEqual(expect.objectContaining({ code: RTS_ERROR_CLOSED }))
    })

    it('numbers requests one after another', () => {
      connection.request('A').catch(() => undefined)
      connection.request('B').catch(() => undefined)
      expect(socket.sent.map(item => item.requestId)).toEqual(['pc-1', 'pc-2'])
    })
  })

  it('rejects a request while not connected', async () => {
    await expect(connection.request('START_SESSION')).rejects.toBeInstanceOf(RtsRequestError)
    await expect(connection.request('START_SESSION')).rejects.toEqual(expect.objectContaining({ code: RTS_ERROR_NOT_CONNECTED }))
  })

  it('uses u- request ids for a participant', () => {
    joinResult = () => of({ pass: 'p', role: 'PARTICIPANT' })
    connection.connect('ABC123')
    const socket = openLast()
    connection.request('SUBMIT_ANSWER').catch(() => undefined)
    expect(socket.sent[0].requestId).toBe('u-1')
  })

  it('sends LEAVE on leave, then closes with 1000 and does not reconnect', () => {
    connection.connect('ABC123')
    const socket = openLast()
    connection.leave()
    expect(socket.sent).toEqual([{ event: 'LEAVE', requestId: 'pc-1', data: {} }])
    expect(socket.closedWith).toBe(1000)
    expect(connection.state).toBe('closed')
    jest.advanceTimersByTime(60000)
    expect(host.join).toHaveBeenCalledTimes(1)
  })

  it('does not open a socket when closed while joining', () => {
    let release: (value: RtsJoinResult) => void = () => undefined
    joinResult = () => new Observable<RtsJoinResult>(subscriber => {
      release = value => subscriber.next(value)
    })
    connection.connect('ABC123')
    connection.close()
    release({ pass: 'late' })
    expect(sockets.length).toBe(0)
  })

  function withSockets(configured: string, location: { protocol: string, host: string } | null): RtsSocketConnection {
    connection.close()
    connection = new RtsSocketConnection(host, resolveLiPlayConfig({ socketUrl: configured }), {
      location,
      webSocketFactory: url => {
        const socket = new MockSocket(url)
        sockets.push(socket)
        return socket
      },
    })
    return connection
  }

  it('opens the socket on the page host when no socketUrl is configured', () => {
    withSockets('', { protocol: 'https:', host: 'cbp.dev' }).connect('ABC123')
    expect(last().url).toBe('wss://cbp.dev/rts/ws?pass=pass-1')
  })

  it('opens the socket the join result names, over the configured one', () => {
    joinResult = () => of({ pass: `pass-${++passes}`, role: 'COORDINATOR', socketUrl: 'wss://rts.dev/rts/ws' })
    withSockets('wss://example.test/rts/ws', { protocol: 'https:', host: 'cbp.dev' }).connect('ABC123')
    expect(last().url).toBe('wss://rts.dev/rts/ws?pass=pass-1')
  })

  it('makes the real connection from the default factory, with the given config', async () => {
    const originalWebSocket = (globalThis as any).WebSocket
    try {
      const made = liSocketConnectionFactory({
        host, config: resolveLiPlayConfig({ socketUrl: 'wss://configured.test/rts/ws', requestTimeoutMs: 500 }),
      }) as RtsSocketConnection
      expect(made).toBeInstanceOf(RtsSocketConnection)
      const socket = await new Promise<MockSocket>(resolve => {
        (globalThis as any).WebSocket = class extends MockSocket {
          constructor(url: string) {
            super(url)
            resolve(this)
          }
        }
        made.connect('ABC123')
      })
      expect(socket.url).toBe(`wss://configured.test/rts/ws?pass=pass-${passes}`)
      socket.open()
      const reply = made.request('START_SESSION')
      jest.advanceTimersByTime(499)
      let settled = false
      reply.catch(() => { settled = true })
      await Promise.resolve()
      expect(settled).toBe(false)
      jest.advanceTimersByTime(1)
      await expect(reply).rejects.toEqual(expect.objectContaining({ code: RTS_ERROR_TIMEOUT }))
      made.close()
    } finally {
      ;(globalThis as any).WebSocket = originalWebSocket
    }
  })
})

describe('RtsSocketConnection in pass mode: who is joining', () => {
  it('hands the host the screen\'s role and view, for validate\'s action and view', () => {
    const join = jest.fn(() => of({ pass: 'p' }))
    const sockets: MockSocket[] = []
    const make = (role: any, view?: any) => new RtsSocketConnection({ join } as any, resolveLiPlayConfig({ socketUrl: 'wss://x/rts/ws' }), {
      role, view, webSocketFactory: url => {
        const socket = new MockSocket(url)
        sockets.push(socket)
        return socket
      },
    })
    make('COORDINATOR', 'DECK').connect('code')
    make('COORDINATOR', 'STAGE').connect('code')
    make('PARTICIPANT').connect('code')
    expect(join.mock.calls.map((call: any[]) => call[1])).toEqual([
      { role: 'COORDINATOR', view: 'DECK' }, { role: 'COORDINATOR', view: 'STAGE' }, { role: 'PARTICIPANT', view: 'DECK' },
    ])
    expect(sockets[0].url).toBe('wss://x/rts/ws?pass=p')
  })

  it('uses a pass handed to connect for the first socket only (the wsUrl on the page\'s host); a reconnect validates again', () => {
    jest.useFakeTimers()
    try {
      const join = jest.fn(() => of({ pass: 'fresh' }))
      const sockets: MockSocket[] = []
      const connection = new RtsSocketConnection({ join } as any, resolveLiPlayConfig({}), {
        role: 'COORDINATOR', view: 'DECK', location: { protocol: 'https:', host: 'portal.example.net' },
        webSocketFactory: url => {
          const socket = new MockSocket(url)
          sockets.push(socket)
          return socket
        },
      })
      connection.connect('code', { pass: 'launched', wsUrl: '/rts/ws', role: 'COORDINATOR' })
      expect(join).not.toHaveBeenCalled()
      expect(sockets[0].url).toBe('wss://portal.example.net/rts/ws?pass=launched')
      expect(connection.passCount).toBe(1)
      sockets[0].open()
      sockets[0].drop(1006)
      jest.advanceTimersByTime(1000)
      expect(join).toHaveBeenCalledTimes(1)
      expect(sockets[1].url).toBe('wss://portal.example.net/rts/ws?pass=fresh')
      connection.close()
    } finally {
      jest.useRealTimers()
    }
  })
})

describe('RtsSocketConnection in query mode (protocol §1.3)', () => {
  let sockets: MockSocket[]
  let join: jest.Mock

  function make(options: { role?: 'COORDINATOR' | 'PARTICIPANT', view?: 'DECK' | 'STAGE', user?: any }): RtsSocketConnection {
    sockets = []
    join = jest.fn()
    return new RtsSocketConnection({ join } as any, resolveLiPlayConfig({ socketMode: 'query', socketUrl: '' }), {
      location: { protocol: 'https:', host: 'portal.example.net' },
      webSocketFactory: url => {
        const socket = new MockSocket(url)
        sockets.push(socket)
        return socket
      },
      ...options,
    })
  }

  afterEach(() => jest.useRealTimers())

  it('a learner: the room key, the signed-in user and PARTICIPANT in the URL; no join pass', () => {
    const connection = make({ role: 'PARTICIPANT', user: () => ({ userId: 'u1', name: 'Asha' }) })
    connection.connect('fe-test-01')
    expect(join).not.toHaveBeenCalled()
    expect(sockets[0].url).toBe('wss://portal.example.net/rts/ws?roomKey=fe-test-01&userId=u1&name=Asha&role=PARTICIPANT')
    expect(connection.role).toBe('PARTICIPANT')
  })

  it('the coordinator, and the stage with view=STAGE', () => {
    make({ role: 'COORDINATOR', view: 'DECK', user: () => ({ userId: 'pc1', name: 'Trainer' }) }).connect('fe-test-01')
    expect(sockets[0].url).toBe('wss://portal.example.net/rts/ws?roomKey=fe-test-01&userId=pc1&name=Trainer&role=COORDINATOR')
    make({ role: 'COORDINATOR', view: 'STAGE', user: () => ({ userId: 'pc1' }) }).connect('fe-test-01')
    expect(sockets[0].url).toBe('wss://portal.example.net/rts/ws?roomKey=fe-test-01&userId=pc1&role=COORDINATOR&view=STAGE')
  })

  it('reconnects to the same URL after a drop, reading the user again', () => {
    jest.useFakeTimers()
    const connection = make({ role: 'PARTICIPANT', user: () => ({ userId: 'u1', name: 'Asha' }) })
    connection.connect('k')
    sockets[0].open()
    sockets[0].drop(1006)
    jest.advanceTimersByTime(1000)
    expect(sockets).toHaveLength(2)
    expect(sockets[1].url).toBe(sockets[0].url)
  })

  it('without a signed-in user there is nothing to connect as: no socket, and it gives up after the retries', () => {
    jest.useFakeTimers()
    const connection = make({ role: 'PARTICIPANT', user: () => null })
    const closes: RtsCloseInfo[] = []
    connection.closed$.subscribe(info => closes.push(info))
    connection.connect('k')
    jest.advanceTimersByTime(120000)
    expect(sockets).toHaveLength(0)
    expect(closes[closes.length - 1]).toEqual(expect.objectContaining({ gaveUp: true }))
  })
})

describe('liSocketUrl', () => {
  it('uses the validate result\'s wsUrl, a relative one on the page\'s host (protocol §1.1)', () => {
    const page = { protocol: 'https:', host: 'portal.qa.example.net' }
    expect(liSocketUrl('', { pass: 'p', wsUrl: '/rts/ws' }, page)).toBe('wss://portal.qa.example.net/rts/ws')
    expect(liSocketUrl('wss://other/ws', { pass: 'p', wsUrl: '/rts/ws' }, page)).toBe('wss://portal.qa.example.net/rts/ws')
    expect(liSocketUrl('', { pass: 'p', wsUrl: 'https://rts.example.net/ws' }, page)).toBe('wss://rts.example.net/ws')
    expect(liSocketUrl('', { pass: 'p', wsUrl: '/rts/ws' }, { protocol: 'http:', host: 'localhost:3001' })).toBe('ws://localhost:3001/rts/ws')
  })

  it('prefers the join result, then the config, then the page host', () => {
    expect(liSocketUrl('wss://a/rts/ws', { pass: 'x', socketUrl: 'wss://b/rts/ws' })).toBe('wss://b/rts/ws')
    expect(liSocketUrl('wss://a/rts/ws', { pass: 'x' })).toBe('wss://a/rts/ws')
    expect(liSocketUrl('', null, { protocol: 'https:', host: 'cbp.dev' })).toBe('wss://cbp.dev/rts/ws')
    expect(liSocketUrl('', null, { protocol: 'http:', host: 'localhost:3000' })).toBe('ws://localhost:3000/rts/ws')
  })

  it('adds the pass as a query parameter', () => {
    expect(liSocketUrlWithPass('wss://a/rts/ws', 'a b')).toBe('wss://a/rts/ws?pass=a%20b')
    expect(liSocketUrlWithPass('wss://a/rts/ws?v=1', 'p')).toBe('wss://a/rts/ws?v=1&pass=p')
  })
})
