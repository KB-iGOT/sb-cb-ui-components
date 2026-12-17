import { LiQuestion } from '../models/li-question.model'
import { RtsFrame } from '../models/li-play.model'
import { FakeRtsConnection } from './fake-rts-connection'
import { liPushQuestionBody } from './rts-adapter'

/** BroadcastChannel in one test: a post reaches every other open channel of the same name, as a copy */
class StubChannel {
  static all: StubChannel[] = []
  onmessage: ((event: { data: any }) => void) | null = null
  closed = false
  readonly posted: any[] = []

  constructor(readonly name: string) {
    StubChannel.all.push(this)
  }

  postMessage(message: any): void {
    this.posted.push(message)
    const data = JSON.parse(JSON.stringify(message))
    StubChannel.all
      .filter(channel => channel !== this && !channel.closed && channel.name === this.name)
      .forEach(channel => channel.onmessage && channel.onmessage({ data }))
  }

  close(): void {
    this.closed = true
  }
}

const CHANNEL = 'li-demo-ABC123'

const QUESTION: LiQuestion = {
  type: 'SINGLE', mode: 'GRADED', text: 'Which is first?',
  options: [{ id: 'o1', text: 'Alpha' }, { id: 'o2', text: 'Beta' }],
  correctOptionIds: ['o2'],
}

describe('FakeRtsConnection mirror (linked demo tabs)', () => {
  const original = (globalThis as any).BroadcastChannel
  const opened: FakeRtsConnection[] = []

  function source(options: any = {}): FakeRtsConnection {
    const fake = new FakeRtsConnection({
      status: 'LIVE', coordinatorEvents: true, mirror: { channel: CHANNEL, role: 'source' },
      participants: [{ userId: 'u1', name: 'Anita Sharma', connected: true }], ...options,
    })
    opened.push(fake)
    return fake
  }

  function follower(options: any = {}): { fake: FakeRtsConnection, frames: RtsFrame[] } {
    const fake = new FakeRtsConnection({ mirror: { channel: CHANNEL, role: 'follower' }, ...options })
    const frames: RtsFrame[] = []
    fake.events$.subscribe(frame => frames.push(frame))
    opened.push(fake)
    return { fake, frames }
  }

  beforeEach(() => {
    StubChannel.all = []
    ;(globalThis as any).BroadcastChannel = StubChannel
  })

  afterEach(() => {
    opened.splice(0).forEach(fake => fake.close())
    ;(globalThis as any).BroadcastChannel = original
  })

  it('opens the channel on connect and closes it with the connection', () => {
    const room = source()
    expect(StubChannel.all.length).toBe(0)
    room.connect('ABC123')
    expect(StubChannel.all.map(channel => channel.name)).toEqual([CHANNEL])
    room.close()
    expect(StubChannel.all[0].closed).toBe(true)
  })

  it('source: posts every frame it emits, replies and events included, in order', async () => {
    const { fake: stage, frames } = follower()
    stage.connect('ABC123')
    const room = source()
    room.connect('ABC123')
    await room.request('PUSH_QUESTION', liPushQuestionBody(QUESTION, 0, 30))
    room.submitAnswer('u1', { choice: [1] })
    room.emit({ event: 'COORDINATOR_AWAY', data: {} })
    expect(frames.map(frame => frame.event)).toEqual([
      'SESSION_STATE', 'PUSH_QUESTION_RESULT', 'QUESTION_PUSHED', 'LIVE_STATS', 'LIVE_RESULTS', 'COORDINATOR_AWAY',
    ])
    expect(frames[0].data.status).toBe('LIVE')
    expect(frames[2].data.questionId).toBe('Q1')
    // counts keyed by the form's option ids (protocol §6.2)
    expect(frames[4].data.counts).toEqual({ o1: 0, o2: 1 })
  })

  it('source: answers a late follower\'s hello with the room as it is now', async () => {
    const room = source()
    room.connect('ABC123')
    await room.request('PUSH_QUESTION', liPushQuestionBody(QUESTION, 0, 30))
    room.submitAnswer('u1', { choice: [1] })
    const { fake: stage, frames } = follower()
    stage.connect('ABC123')
    expect(stage.state).toBe('open')
    expect(frames.map(frame => frame.event)).toEqual(['SESSION_STATE'])
    expect(frames[0].data.currentPush.pushId).toBe('push-1')
    expect(frames[0].data.currentPush.answered).toBe(1)
    expect(frames[0].data.participants.map((person: any) => person.userId)).toEqual(['u1'])
  })

  it('follower: says hello on connect and on every reconnect; before the source is up nothing comes', () => {
    const { fake: stage, frames } = follower()
    stage.connect('ABC123')
    const channel = StubChannel.all.find(item => item.name === CHANNEL)!
    expect(channel.posted).toEqual([{ kind: 'li-fake-hello' }])
    expect(frames).toEqual([])
    const room = source()
    room.connect('ABC123')
    expect(frames.map(frame => frame.event)).toEqual(['SESSION_STATE'])
    stage.simulateClose(1006)
    expect(stage.passCount).toBe(2)
    expect(channel.posted.length).toBe(2)
    expect(frames.map(frame => frame.event)).toEqual(['SESSION_STATE', 'SESSION_STATE'])
  })

  it('follower: simulates nothing and sends nothing to the room', async () => {
    jest.useFakeTimers()
    try {
      const room = source()
      room.connect('ABC123')
      const { fake: stage, frames } = follower({ status: 'LIVE', autoJoin: { everyMs: 10 }, simulateAnswers: { everyMs: 10 } })
      stage.connect('ABC123')
      jest.advanceTimersByTime(100)
      expect(frames.map(frame => frame.event)).toEqual(['SESSION_STATE'])
      await expect(stage.request('START_SESSION', {})).rejects.toMatchObject({ code: 'FORBIDDEN' })
      expect(frames.map(frame => frame.event)).toEqual(['SESSION_STATE'])
      expect(room.status).toBe('LIVE')
      // the source ignores what is not a hello
      const channel = StubChannel.all.find(item => item.name === CHANNEL && !item.closed)!
      channel.postMessage({ kind: 'li-fake-frame', frame: { event: 'SESSION_ENDED', data: {} } })
      expect(room.status).toBe('LIVE')
    } finally {
      jest.useRealTimers()
    }
  })

  it('follower: plays frames only while open, after its own latency', async () => {
    jest.useFakeTimers()
    try {
      const room = source()
      room.connect('ABC123')
      const { fake: stage, frames } = follower({ latencyMs: 50 })
      stage.connect('ABC123')
      expect(stage.state).toBe('connecting')
      jest.advanceTimersByTime(50)
      // hello → SESSION_STATE, played after the latency
      expect(frames).toEqual([])
      jest.advanceTimersByTime(50)
      expect(frames.map(frame => frame.event)).toEqual(['SESSION_STATE'])
      stage.close()
      room.emit({ event: 'COORDINATOR_AWAY', data: {} })
      jest.advanceTimersByTime(100)
      expect(frames.map(frame => frame.event)).toEqual(['SESSION_STATE'])
    } finally {
      jest.useRealTimers()
    }
  })

  it('source: tells its followers the coordinator is away when it closes', async () => {
    const room = source()
    room.connect('ABC123')
    await room.request('PUSH_QUESTION', liPushQuestionBody(QUESTION, 0, 30))
    const { fake: stage, frames } = follower()
    stage.connect('ABC123')
    room.leave()
    expect(frames.map(frame => frame.event)).toEqual(['SESSION_STATE', 'COORDINATOR_AWAY'])
    expect(StubChannel.all.find(channel => channel !== undefined && channel.name === CHANNEL)!.closed).toBe(true)
    // a follower closing posts nothing
    const count = frames.length
    stage.close()
    expect(frames.length).toBe(count)
  })

  it('does nothing without BroadcastChannel', async () => {
    ;(globalThis as any).BroadcastChannel = undefined
    const room = source()
    room.connect('ABC123')
    await room.request('START_SESSION', {})
    const { fake: stage, frames } = follower()
    stage.connect('ABC123')
    expect(stage.state).toBe('open')
    expect(frames).toEqual([])
  })

  it('without mirror, a fake opens no channel', () => {
    const fake = new FakeRtsConnection({})
    opened.push(fake)
    fake.connect('ABC123')
    expect(StubChannel.all.length).toBe(0)
  })
})
