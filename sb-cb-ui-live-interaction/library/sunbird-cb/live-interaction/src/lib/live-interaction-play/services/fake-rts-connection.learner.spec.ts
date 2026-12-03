import { RtsFrame } from '../models/li-play.model'
import { FakeRtsConnection } from './fake-rts-connection'

const QUESTION = {
  questionId: 'Q1',
  questionIndex: 0,
  question: { type: 'SINGLE', text: 'Pick one', options: ['A', 'B', 'C'], correct: [1] },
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
    expect(pushed.data).toEqual(expect.objectContaining({ questionId: 'Q1', type: 'SINGLE', options: ['A', 'B', 'C'], answersOpen: true }))
    expect(pushed.data.correct).toBeUndefined()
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

    const submit = (data: any) => fake.request('SUBMIT_ANSWER', { pushId: fake.currentPushId, ...data }).then(frame => frame.data)

    it('records the answer, counts it and replies RECORDED', async () => {
      await expect(submit({ choice: ['1'] })).resolves.toEqual({ status: 'RECORDED' })
      expect(fake.selfAnswered).toBe(true)
      const results = frames.filter(frame => frame.event === 'LIVE_RESULTS').pop() as RtsFrame
      expect(results.data.counts).toEqual([0, 1, 0])
    })

    it('refuses a second answer: ALREADY_ANSWERED', async () => {
      await submit({ choice: ['0'] })
      await expect(submit({ choice: ['2'] })).resolves.toEqual({ status: 'NOT_RECORDED', reason: 'ALREADY_ANSWERED' })
    })

    it('refuses after answers closed: ANSWERS_STOPPED', async () => {
      fake.drive('STOP_ANSWERS')
      await expect(submit({ choice: ['0'] })).resolves.toEqual({ status: 'NOT_RECORDED', reason: 'ANSWERS_STOPPED' })
    })

    it('refuses while the coordinator is away: PAUSED', async () => {
      fake.coordinatorAway()
      expect(events()).toContain('COORDINATOR_AWAY')
      await expect(submit({ choice: ['0'] })).resolves.toEqual({ status: 'NOT_RECORDED', reason: 'PAUSED' })
      fake.coordinatorBack()
      expect(events()).toContain('COORDINATOR_BACK')
      await expect(submit({ choice: ['0'] })).resolves.toEqual({ status: 'RECORDED' })
    })

    it('refuses an answer to an older push: NOT_CURRENT_QUESTION', async () => {
      await expect(fake.request('SUBMIT_ANSWER', { pushId: 'push-0', choice: ['0'] }).then(frame => frame.data))
        .resolves.toEqual({ status: 'NOT_RECORDED', reason: 'NOT_CURRENT_QUESTION' })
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
    await fake.request('SUBMIT_ANSWER', { pushId: fake.currentPushId, choice: ['0'] })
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
    expect(closes.pop()).toEqual({ code: 1000, willRetry: false, gaveUp: false })
  })
})
