import { LiConnectionState, RtsCloseInfo, RtsFrame } from '../models/li-play.model'
import { FakeRtsConnection } from './fake-rts-connection'
import { RTS_ERROR_NOT_CONNECTED, RTS_ERROR_TIMEOUT } from './rts-connection'

describe('FakeRtsConnection', () => {
  let fake: FakeRtsConnection
  let frames: RtsFrame[]
  let states: LiConnectionState[]
  let closes: RtsCloseInfo[]

  function make(options = {}): FakeRtsConnection {
    fake = new FakeRtsConnection(options)
    frames = []
    states = []
    closes = []
    fake.events$.subscribe(frame => frames.push(frame))
    fake.state$.subscribe(state => states.push(state))
    fake.closed$.subscribe(info => closes.push(info))
    return fake
  }

  afterEach(() => {
    if (fake) {
      fake.close()
    }
    jest.useRealTimers()
  })

  it('sends a scripted SESSION_STATE on connect, with a new pass', () => {
    make({ participants: [{ userId: 'u1', name: 'Anita', connected: true }] })
    fake.connect('ABC123')
    expect(fake.rtsCode).toBe('ABC123')
    expect(fake.passCount).toBe(1)
    expect(states).toEqual(['idle', 'connecting', 'open'])
    expect(frames[0]).toEqual(expect.objectContaining({
      event: 'SESSION_STATE',
      data: expect.objectContaining({ role: 'COORDINATOR', status: 'WAITING', connected: 1 }),
    }))
  })

  it('answers START_SESSION and goes LIVE', async () => {
    make()
    fake.connect('ABC123')
    const reply = await fake.request('START_SESSION')
    expect(reply).toEqual(expect.objectContaining({ event: 'START_SESSION_RESULT', requestId: 'pc-1', status: 'OK' }))
    expect(fake.status).toBe('LIVE')
    expect(fake.sent).toEqual([{ event: 'START_SESSION', requestId: 'pc-1', data: {} }])
    expect(frames.map(frame => frame.event)).toEqual(['SESSION_STATE', 'START_SESSION_RESULT'])
  })

  it('also sends SESSION_STARTED to the coordinator with coordinatorEvents (B5)', async () => {
    make({ coordinatorEvents: true })
    fake.connect('ABC123')
    await fake.request('START_SESSION')
    expect(frames.map(frame => frame.event)).toContain('SESSION_STARTED')
  })

  it('fails a request with failWith', async () => {
    make({ failWith: { START_SESSION: 'NOT_LIVE' } })
    fake.connect('ABC123')
    await expect(fake.request('START_SESSION')).rejects.toEqual(expect.objectContaining({ code: 'NOT_LIVE' }))
    expect(fake.status).toBe('WAITING')
  })

  it('times out held requests, or answers them on release', async () => {
    jest.useFakeTimers()
    make({ holdRequests: true, requestTimeoutMs: 500 })
    fake.connect('ABC123')
    const timedOut = fake.request('START_SESSION')
    jest.advanceTimersByTime(500)
    await expect(timedOut).rejects.toEqual(expect.objectContaining({ code: RTS_ERROR_TIMEOUT }))

    const released = fake.request('START_SESSION')
    fake.releaseRequests()
    await expect(released).resolves.toEqual(expect.objectContaining({ status: 'OK' }))
  })

  it('refuses requests while not open', async () => {
    make()
    await expect(fake.request('START_SESSION')).rejects.toEqual(expect.objectContaining({ code: RTS_ERROR_NOT_CONNECTED }))
  })

  it('ends on END_SESSION with SESSION_ENDED and close 1000', async () => {
    make()
    fake.connect('ABC123')
    await fake.request('END_SESSION')
    expect(frames.map(frame => frame.event)).toEqual(['SESSION_STATE', 'END_SESSION_RESULT', 'SESSION_ENDED'])
    expect(closes).toEqual([{ code: 1000, willRetry: false, gaveUp: false, ended: true }])
    expect(fake.state).toBe('closed')
  })

  it('sends PARTICIPANT_JOINED and PARTICIPANT_LEFT with the connected count', () => {
    make()
    fake.connect('ABC123')
    fake.addParticipant({ userId: 'u1', name: 'Anita' })
    fake.addParticipant({ userId: 'u2', name: 'Rahul' })
    fake.removeParticipant('u1')
    const people = frames.slice(1)
    expect(people.map(frame => [frame.event, frame.data.userId, frame.data.connected])).toEqual([
      ['PARTICIPANT_JOINED', 'u1', 1], ['PARTICIPANT_JOINED', 'u2', 2], ['PARTICIPANT_LEFT', 'u1', 1],
    ])
    expect(people[0].data.joinedAt).toEqual(expect.any(Number))
    expect(people[0].ts).toEqual(expect.any(Number))
  })

  it('reconnects after a drop with a new pass and a fresh SESSION_STATE', () => {
    make()
    fake.connect('ABC123')
    fake.addParticipant({ userId: 'u1', name: 'Anita' })
    fake.simulateClose(1006)
    expect(closes).toEqual([{ code: 1006, willRetry: true, gaveUp: false }])
    expect(fake.passCount).toBe(2)
    expect(fake.state).toBe('open')
    expect(frames[frames.length - 1].data.participants.map((person: any) => person.userId)).toEqual(['u1'])
  })

  it('stays closed after a stop code', () => {
    make()
    fake.connect('ABC123')
    fake.simulateClose(4429)
    expect(fake.state).toBe('closed')
    expect(fake.passCount).toBe(1)
  })

  it('gives up with simulateUnreachable, and comes back on retry', () => {
    make()
    fake.connect('ABC123')
    fake.simulateUnreachable()
    expect(fake.state).toBe('closed')
    expect(closes[closes.length - 1]).toEqual({ code: 1006, willRetry: false, gaveUp: true })
    fake.retry()
    expect(fake.state).toBe('open')
    expect(fake.passCount).toBe(2)
  })

  it('delivers after latencyMs', () => {
    jest.useFakeTimers()
    make({ latencyMs: 100 })
    fake.connect('ABC123')
    expect(fake.state).toBe('connecting')
    jest.advanceTimersByTime(100)
    expect(fake.state).toBe('open')
  })

  it('records LEAVE and closes on leave', () => {
    make()
    fake.connect('ABC123')
    fake.leave()
    expect(fake.sent.map(item => item.event)).toEqual(['LEAVE'])
    expect(fake.state).toBe('closed')
  })

  it('lets demo learners join once LIVE in autoJoin mode, and one in five leave', async () => {
    jest.useFakeTimers()
    make({ autoJoin: { everyMs: 1000, max: 5, names: ['A', 'B', 'C', 'D', 'E'] } })
    fake.connect('ABC123')
    jest.advanceTimersByTime(5000)
    expect(frames.length).toBe(1)
    await fake.request('START_SESSION')
    jest.advanceTimersByTime(10000)
    const joined = frames.filter(frame => frame.event === 'PARTICIPANT_JOINED')
    const left = frames.filter(frame => frame.event === 'PARTICIPANT_LEFT')
    expect(joined.map(frame => frame.data.name)).toEqual(['A', 'B', 'C', 'D', 'E'])
    expect(left.length).toBe(1)
    expect(fake.connected).toBe(4)
  })
})
