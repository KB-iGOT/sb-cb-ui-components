import { RtsFrame } from '../models/li-play.model'
import { FakeRtsConnection } from './fake-rts-connection'

/** as a coordinator pushes it (protocol §5.2) */
const QUESTION = {
  questionId: 'Q1',
  question: {
    type: 'SINGLE', mode: 'GRADED', text: 'Pick one',
    options: [{ id: 'oA', text: 'A' }, { id: 'oB', text: 'B' }, { id: 'oC', text: 'C' }],
    correctOptionIds: ['oB'],
  },
}

describe('FakeRtsConnection as a learner (role PARTICIPANT)', () => {
  let fake: FakeRtsConnection
  let frames: RtsFrame[]

  function make(options = {}): FakeRtsConnection {
    fake = new FakeRtsConnection({ role: 'PARTICIPANT', selfUserId: 'me', ...options })
    frames = []
    fake.events$.subscribe(frame => frames.push(frame))
    return fake
  }

  const events = () => frames.map(frame => frame.event)

  afterEach(() => {
    if (fake) {
      fake.destroy()
    }
  })

  it('drive(START_SESSION) sends the learner SESSION_STARTED, not the _RESULT', () => {
    make()
    fake.connect('CODE')
    frames.length = 0
    expect(fake.drive('START_SESSION')).toBeNull()
    expect(fake.status).toBe('LIVE')
    expect(events()).toEqual(['SESSION_STARTED'])
  })

  it('drive(PUSH_QUESTION) sends QUESTION_PUSHED without the answer key', () => {
    make({ status: 'LIVE' })
    fake.connect('CODE')
    frames.length = 0
    fake.drive('PUSH_QUESTION', QUESTION)
    const pushed = frames.find(frame => frame.event === 'QUESTION_PUSHED') as RtsFrame
    expect(pushed.data).toEqual(expect.objectContaining({
      questionId: 'Q1', type: 'SINGLE', mode: 'GRADED', answersOpen: true,
      options: [{ id: 'oA', text: 'A', imageUrl: null }, { id: 'oB', text: 'B', imageUrl: null }, { id: 'oC', text: 'C', imageUrl: null }],
    }))
    expect(pushed.data.correctOptionIds).toBeUndefined()
    expect(events()).not.toContain('PUSH_QUESTION_RESULT')
  })

  it('drive returns the refusal code', () => {
    make()
    expect(fake.drive('PUSH_QUESTION', QUESTION)).toBe('NOT_LIVE')
  })

  describe('SUBMIT_ANSWER', () => {
    beforeEach(() => {
      make({ status: 'LIVE' })
      fake.connect('CODE')
      fake.drive('PUSH_QUESTION', QUESTION)
    })

    /** the reply as the protocol sends it: the status on the frame, the reason in error.code (§3.2, §5.6) */
    const outcome = (frame: RtsFrame) => frame.error ? { status: frame.status, code: frame.error.code } : { status: frame.status }
    const submit = (data: any) => fake.request('SUBMIT_ANSWER', { pushId: fake.currentPushId, ...data }).then(outcome)

    it('records the answer by option id, counts it and replies RECORDED', async () => {
      await expect(submit({ choice: ['oB'] })).resolves.toEqual({ status: 'RECORDED' })
      expect(fake.selfAnswered).toBe(true)
      const results = frames.filter(frame => frame.event === 'LIVE_RESULTS').pop() as RtsFrame
      expect(results.data.counts).toEqual({ oA: 0, oB: 1, oC: 0 })
    })

    it('refuses a second answer: ALREADY_ANSWERED', async () => {
      await submit({ choice: ['oA'] })
      await expect(submit({ choice: ['oC'] })).resolves.toEqual({ status: 'NOT_RECORDED', code: 'ALREADY_ANSWERED' })
    })

    it('refuses positions, unknown ids and two picks on a single choice: INVALID_ANSWER', async () => {
      await expect(submit({ choice: ['1'] })).resolves.toEqual({ status: 'NOT_RECORDED', code: 'INVALID_ANSWER' })
      await expect(submit({ choice: ['oA', 'oB'] })).resolves.toEqual({ status: 'NOT_RECORDED', code: 'INVALID_ANSWER' })
      expect(fake.selfAnswered).toBe(false)
    })

    it('refuses after answers closed: ANSWERS_STOPPED', async () => {
      fake.drive('STOP_ANSWERS')
      await expect(submit({ choice: ['oA'] })).resolves.toEqual({ status: 'NOT_RECORDED', code: 'ANSWERS_STOPPED' })
    })

    it('refuses while the coordinator is away (not LIVE): ANSWERS_STOPPED', async () => {
      fake.coordinatorAway()
      expect(events()).toContain('COORDINATOR_AWAY')
      await expect(submit({ choice: ['oA'] })).resolves.toEqual({ status: 'NOT_RECORDED', code: 'ANSWERS_STOPPED' })
      fake.coordinatorBack()
      expect(events()).toContain('COORDINATOR_BACK')
      await expect(submit({ choice: ['oA'] })).resolves.toEqual({ status: 'RECORDED' })
    })

    it('refuses an answer to an older push: NOT_CURRENT_QUESTION', async () => {
      await expect(fake.request('SUBMIT_ANSWER', { pushId: 'push-0', choice: ['oA'] }).then(outcome))
        .resolves.toEqual({ status: 'NOT_RECORDED', code: 'NOT_CURRENT_QUESTION' })
    })

    it('a second STOP_ANSWERS changes nothing (the first close wins)', () => {
      fake.drive('STOP_ANSWERS', { reason: 'TIMER' })
      fake.drive('STOP_ANSWERS', { reason: 'BY_COORDINATOR' })
      const stops = frames.filter(frame => frame.event === 'ANSWERS_STOPPED')
      expect(stops.map(frame => frame.data.reason)).toEqual(['TIMER'])
    })

    it('takes words and text', async () => {
      fake.drive('PUSH_QUESTION', { questionId: 'Q2', question: { type: 'WORD_CLOUD', text: 'Words' } })
      await expect(submit({ words: ['Trust', 'care'] })).resolves.toEqual({ status: 'RECORDED' })
      const cloud = frames.filter(frame => frame.event === 'LIVE_RESULTS').pop() as RtsFrame
      expect(cloud.data.top).toEqual([{ word: 'care', count: 1 }, { word: 'trust', count: 1 }])
      fake.drive('PUSH_QUESTION', { questionId: 'Q3', question: { type: 'TEXT', text: 'Say' } })
      await expect(submit({ text: 'More examples' })).resolves.toEqual({ status: 'RECORDED' })
    })
  })

  it('SESSION_STATE carries myAnswer {status} once this learner answered', async () => {
    make({ status: 'LIVE' })
    fake.connect('CODE')
    fake.drive('PUSH_QUESTION', QUESTION)
    expect(fake.sessionState().data.myAnswer).toBeNull()
    await fake.request('SUBMIT_ANSWER', { pushId: fake.currentPushId, choice: ['oA'] })
    expect(fake.sessionState().data.myAnswer).toEqual({ status: 'RECORDED' })
  })

  it('the room runs on after Leave; the learner gets frames only while connected', () => {
    jest.useFakeTimers()
    try {
      make({ status: 'LIVE' })
      fake.connect('CODE')
      fake.drive('PUSH_QUESTION', { ...QUESTION, timerSec: 10 })
      fake.leave()
      expect(fake.sent.map(item => item.event)).toContain('LEAVE')
      frames.length = 0
      // the question's timer still runs out while the learner is away
      jest.advanceTimersByTime(10000)
      expect(frames).toEqual([])
      fake.connect('CODE')
      const state = frames.find(frame => frame.event === 'SESSION_STATE') as RtsFrame
      expect(state.data.currentPush.answersOpen).toBe(false)
    } finally {
      jest.useRealTimers()
    }
  })

  it('drive(END_SESSION) ends the run and closes the socket with 1000', () => {
    make({ status: 'LIVE' })
    const closes: any[] = []
    fake.closed$.subscribe(info => closes.push(info))
    fake.connect('CODE')
    fake.drive('END_SESSION')
    expect(events()).toContain('SESSION_ENDED')
    expect(fake.state).toBe('closed')
    expect(closes.pop()).toEqual({ code: 1000, willRetry: false, gaveUp: false, ended: true })
  })
})
