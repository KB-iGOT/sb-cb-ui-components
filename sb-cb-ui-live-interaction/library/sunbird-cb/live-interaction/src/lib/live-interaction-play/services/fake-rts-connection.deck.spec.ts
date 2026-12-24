import { RtsFrame } from '../models/li-play.model'
import { FakeRtsConnection, FakeRtsOptions } from './fake-rts-connection'

/** as the coordinator pushes it (protocol §5.2) */
const singleBody = {
  questionId: 'Q1',
  timerSec: 30,
  question: {
    type: 'SINGLE', mode: 'GRADED', text: 'Pick one',
    options: [{ id: 'oA', text: 'A' }, { id: 'oB', text: 'B' }, { id: 'oC', text: 'C' }],
    correctOptionIds: ['oB'],
  },
}
const OPTIONS = [{ id: 'oA', text: 'A', imageUrl: null }, { id: 'oB', text: 'B', imageUrl: null }, { id: 'oC', text: 'C', imageUrl: null }]

describe('FakeRtsConnection: the Question Deck', () => {
  let fake: FakeRtsConnection
  let frames: RtsFrame[]

  function make(options: FakeRtsOptions = {}): FakeRtsConnection {
    fake = new FakeRtsConnection({ status: 'LIVE', ...options })
    frames = []
    fake.events$.subscribe(frame => frames.push(frame))
    fake.connect('ABC123')
    frames = []
    return fake
  }

  function events(): string[] {
    return frames.map(frame => frame.event)
  }

  function last(event: string): RtsFrame {
    return frames.filter(frame => frame.event === event).pop() as RtsFrame
  }

  afterEach(() => {
    if (fake) {
      fake.close()
    }
    jest.useRealTimers()
  })

  it('answers PUSH_QUESTION with the pushId, questionId and end time', async () => {
    jest.useFakeTimers({ now: 1000000 })
    make()
    const reply = await fake.request('PUSH_QUESTION', singleBody)
    expect(reply.data).toEqual({ pushId: 'push-1', questionId: 'Q1', endsAt: 1030000, answersOpen: true })
    expect(fake.currentPushId).toBe('push-1')
    expect(events()).toEqual(['PUSH_QUESTION_RESULT'])
  })

  it('sends coordinators QUESTION_PUSHED with the answer key (B5), and questionIndex with questionProgress (B14)', async () => {
    make({ coordinatorEvents: true, features: { questionProgress: true } })
    const reply = await fake.request('PUSH_QUESTION', { ...singleBody, questionId: 'Q2' })
    expect(reply.data.questionIndex).toBe(1)
    expect(last('QUESTION_PUSHED').data).toEqual(expect.objectContaining({
      pushId: 'push-1', questionId: 'Q2', questionIndex: 1, type: 'SINGLE', mode: 'GRADED', text: 'Pick one', options: OPTIONS,
      correctOptionIds: ['oB'], answersOpen: true, endsAt: expect.any(Number),
    }))
  })

  it('pushes without a timer as no time limit', async () => {
    make()
    const reply = await fake.request('PUSH_QUESTION', { questionId: 'Q1', question: { type: 'TEXT', text: 'Why?', options: [] } })
    expect(reply.data.endsAt).toBeNull()
  })

  it('refuses a push before the session is LIVE, and without a question', async () => {
    make({ status: 'WAITING' })
    await expect(fake.request('PUSH_QUESTION', singleBody)).rejects.toEqual(expect.objectContaining({ code: 'NOT_LIVE' }))
    fake.status = 'LIVE'
    await expect(fake.request('PUSH_QUESTION', { questionId: 'Q1' })).rejects.toEqual(expect.objectContaining({ code: 'BAD_MESSAGE' }))
  })

  it('stops and resumes answers with ANSWERS_STOPPED / ANSWERS_RESUMED and a new end time', async () => {
    jest.useFakeTimers({ now: 1000000 })
    make()
    await fake.request('PUSH_QUESTION', singleBody)
    await fake.request('STOP_ANSWERS', { pushId: 'push-1' })
    expect(last('ANSWERS_STOPPED').data).toEqual({ pushId: 'push-1', reason: 'BY_COORDINATOR' })
    jest.setSystemTime(1050000)
    const reply = await fake.request('RESUME_ANSWERS', { pushId: 'push-1', timerSec: 20 })
    expect(reply.data).toEqual({ pushId: 'push-1', endsAt: 1070000 })
    expect(last('ANSWERS_RESUMED').data).toEqual({ pushId: 'push-1', endsAt: 1070000 })
    await fake.request('STOP_ANSWERS', { pushId: 'push-1' })
    const open = await fake.request('RESUME_ANSWERS', { pushId: 'push-1' })
    // like the server, which drops null fields
    expect(open.data).toEqual({ pushId: 'push-1' })
    expect(last('ANSWERS_RESUMED').data).toEqual({ pushId: 'push-1' })
  })

  it('refuses a request for a question that is not the live one', async () => {
    make()
    await expect(fake.request('STOP_ANSWERS', { pushId: 'push-1' })).rejects.toEqual(expect.objectContaining({ code: 'NOT_CURRENT_QUESTION' }))
    await fake.request('PUSH_QUESTION', singleBody)
    await expect(fake.request('REVEAL_ANSWER', { pushId: 'push-9' })).rejects.toEqual(expect.objectContaining({ code: 'NOT_CURRENT_QUESTION' }))
  })

  it('closes answers when the timer runs out: ANSWERS_STOPPED {reason: TIMER}', async () => {
    jest.useFakeTimers()
    make()
    await fake.request('PUSH_QUESTION', { ...singleBody, timerSec: 10 })
    jest.advanceTimersByTime(9999)
    expect(events()).not.toContain('ANSWERS_STOPPED')
    jest.advanceTimersByTime(1)
    expect(last('ANSWERS_STOPPED').data).toEqual({ pushId: 'push-1', reason: 'TIMER' })
  })

  it('shows results with RESULTS_SHOWN and reveals the answer key with ANSWER_REVEALED', async () => {
    make()
    await fake.request('PUSH_QUESTION', singleBody)
    await fake.request('SHOW_RESULTS', { pushId: 'push-1' })
    expect(last('RESULTS_SHOWN').data).toEqual({ pushId: 'push-1', results: { total: 0, counts: { oA: 0, oB: 0, oC: 0 } } })
    await fake.request('REVEAL_ANSWER', { pushId: 'push-1' })
    expect(last('ANSWER_REVEALED').data).toEqual({ pushId: 'push-1', correctOptionIds: ['oB'] })
  })

  it('refuses to reveal a poll or a word cloud: NOT_GRADED, as the server does', async () => {
    make()
    await fake.request('PUSH_QUESTION', { questionId: 'Q3', question: { type: 'SINGLE', text: 'Poll', options: ['A', 'B'] } })
    await expect(fake.request('REVEAL_ANSWER', { pushId: 'push-1' })).rejects.toEqual(expect.objectContaining({ code: 'NOT_GRADED' }))
    await fake.request('PUSH_QUESTION', { questionId: 'Q5', question: { type: 'WORD_CLOUD', text: 'One word' } })
    await expect(fake.request('REVEAL_ANSWER', { pushId: 'push-2' })).rejects.toEqual(expect.objectContaining({ code: 'NOT_GRADED' }))
    expect(events()).not.toContain('ANSWER_REVEALED')
  })

  it('reveals an open-ended question\'s answers, oldest first and without names', async () => {
    make()
    await fake.request('PUSH_QUESTION', { questionId: 'Q4', question: { type: 'TEXT', text: 'Any comments?' } })
    await fake.request('REVEAL_ANSWER', { pushId: 'push-1' })
    expect(last('ANSWER_REVEALED').data).toEqual({ pushId: 'push-1', answers: [] })
  })

  it('answers HIDE_RESULTS and UPDATE_TIMER only with their features (B12, B7)', async () => {
    jest.useFakeTimers({ now: 1000000 })
    make()
    await fake.request('PUSH_QUESTION', singleBody)
    await expect(fake.request('HIDE_RESULTS', { pushId: 'push-1' })).rejects.toEqual(expect.objectContaining({ code: 'UNKNOWN_EVENT' }))
    await expect(fake.request('UPDATE_TIMER', { pushId: 'push-1', timerSec: 60 })).rejects.toEqual(expect.objectContaining({ code: 'UNKNOWN_EVENT' }))
    fake.close()

    make({ features: { hideResults: true, updateTimer: true } })
    await fake.request('PUSH_QUESTION', singleBody)
    await fake.request('HIDE_RESULTS', { pushId: 'push-1' })
    expect(last('RESULTS_HIDDEN').data).toEqual({ pushId: 'push-1' })
    await fake.request('UPDATE_TIMER', { pushId: 'push-1', timerSec: 60 })
    expect(last('TIMER_UPDATED').data).toEqual({ pushId: 'push-1', endsAt: 1060000 })
    await fake.request('UPDATE_TIMER', { pushId: 'push-1', timerSec: null })
    expect(last('TIMER_UPDATED').data).toEqual({ pushId: 'push-1', endsAt: null })
    // no limit: the old timer does not close answers
    jest.advanceTimersByTime(120000)
    expect(events()).not.toContain('ANSWERS_STOPPED')
  })

  it('counts a learner\'s answer: LIVE_STATS, LIVE_RESULTS, and ANSWER_RECEIVED with respondents (B8)', async () => {
    make({ features: { respondents: true }, participants: [{ userId: 'u1', name: 'Anita', connected: true }] })
    await fake.request('PUSH_QUESTION', singleBody)
    expect(fake.submitAnswer('u1', { choice: [2] })).toBe(true)
    expect(fake.submitAnswer('u1', { choice: [0] })).toBe(false)
    expect(events().slice(-3)).toEqual(['LIVE_STATS', 'LIVE_RESULTS', 'ANSWER_RECEIVED'])
    expect(last('LIVE_STATS').data).toEqual({ pushId: 'push-1', connected: 1, answered: 1 })
    expect(last('LIVE_RESULTS').data).toEqual({ pushId: 'push-1', total: 1, counts: { oA: 0, oB: 0, oC: 1 } })
    expect(last('ANSWER_RECEIVED').data).toEqual(expect.objectContaining({ pushId: 'push-1', userId: 'u1', name: 'Anita' }))
  })

  it('sends the top words for a word cloud and the texts for open-ended', async () => {
    make({ participants: [{ userId: 'u1', name: 'Anita', connected: true }, { userId: 'u2', name: 'Rahul', connected: true }] })
    await fake.request('PUSH_QUESTION', { questionId: 'Q4', question: { type: 'WORD_CLOUD', text: 'Words', options: [] } })
    fake.submitAnswer('u1', { words: ['Design', 'flow'] })
    fake.submitAnswer('u2', { words: ['design'] })
    // shown as first written; a spelling that differs only in case counts with it
    expect(last('LIVE_RESULTS').data).toEqual({ pushId: 'push-1', total: 2, top: [{ word: 'Design', count: 2 }, { word: 'flow', count: 1 }] })

    await fake.request('PUSH_QUESTION', { questionId: 'Q5', question: { type: 'TEXT', text: 'Why', options: [] } })
    fake.submitAnswer('u1', { text: '<b>bold</b>' })
    expect(last('LIVE_TEXT_ANSWERS').data).toEqual({
      pushId: 'push-2', items: [{ name: 'Anita', text: '<b>bold</b>', answeredAt: expect.any(Number) }],
    })
  })

  it('ignores an answer once answers are closed', async () => {
    make({ participants: [{ userId: 'u1', name: 'Anita', connected: true }] })
    await fake.request('PUSH_QUESTION', singleBody)
    await fake.request('STOP_ANSWERS', { pushId: 'push-1' })
    expect(fake.submitAnswer('u1', { choice: [0] })).toBe(false)
  })

  it('simulates the learners answering after a push, by type, until answers close', async () => {
    jest.useFakeTimers()
    make({
      simulateAnswers: { everyMs: 100 },
      participants: ['u1', 'u2', 'u3'].map(userId => ({ userId, name: userId, connected: true })),
    })
    await fake.request('PUSH_QUESTION', singleBody)
    jest.advanceTimersByTime(250)
    expect(frames.filter(frame => frame.event === 'LIVE_STATS').map(frame => frame.data.answered)).toEqual([1, 2])
    await fake.request('STOP_ANSWERS', { pushId: 'push-1' })
    jest.advanceTimersByTime(1000)
    expect(last('LIVE_STATS').data.answered).toBe(2)
    await fake.request('RESUME_ANSWERS', { pushId: 'push-1' })
    jest.advanceTimersByTime(1000)
    expect(last('LIVE_STATS').data.answered).toBe(3)
    const counts = last('LIVE_RESULTS').data.counts as Record<string, number>
    expect(Object.keys(counts).reduce((sum, id) => sum + counts[id], 0)).toBe(3)

    await fake.request('PUSH_QUESTION', { questionId: 'Q4', question: { type: 'WORD_CLOUD', text: 'Words', options: [] } })
    jest.advanceTimersByTime(300)
    expect(last('LIVE_RESULTS').data.top.length).toBeGreaterThan(0)

    await fake.request('PUSH_QUESTION', { questionId: 'Q5', question: { type: 'TEXT', text: 'Why', options: [] } })
    jest.advanceTimersByTime(100)
    expect(last('LIVE_TEXT_ANSWERS').data.items[0].text).toEqual(expect.any(String))
  })

  it('rebuilds the live question in SESSION_STATE, with respondents (B8) and the completed list (B14)', async () => {
    make({
      features: { respondents: true, questionProgress: true },
      participants: [{ userId: 'u1', name: 'Anita', connected: true }],
    })
    await fake.request('PUSH_QUESTION', singleBody)
    fake.submitAnswer('u1', { choice: [1] })
    await fake.request('PUSH_QUESTION', { ...singleBody, questionId: 'Q2' })
    fake.submitAnswer('u1', { choice: [0] })
    await fake.request('STOP_ANSWERS', { pushId: 'push-2' })
    const state = fake.sessionState().data
    expect(state.currentPush).toEqual(expect.objectContaining({
      pushId: 'push-2', questionId: 'Q2', questionIndex: 1, answersOpen: false, answered: 1, answerRevealed: false,
      results: { total: 1, counts: { oA: 1, oB: 0, oC: 0 } },
      respondents: [expect.objectContaining({ userId: 'u1', name: 'Anita' })],
    }))
    // a coordinator's current push carries the answer key even before the reveal (§6.1)
    expect(state.currentPush.correctOptionIds).toEqual(['oB'])
    expect(state.pushes).toEqual([{ pushId: 'push-1', questionId: 'Q1', questionIndex: 0, closedAt: expect.any(Number), total: 1 }])
  })

  it('sends the answer in ANSWER_RECEIVED: choice ids and verdict for choice, words for a word cloud, nothing for open-ended', async () => {
    make({ features: { respondents: true }, participants: [{ userId: 'u1', name: 'Anita', connected: true }, { userId: 'u2', name: 'Rahul', connected: true }] })
    await fake.request('PUSH_QUESTION', singleBody)
    fake.submitAnswer('u1', { choice: [1] })
    expect(last('ANSWER_RECEIVED').data).toEqual({ pushId: 'push-1', questionId: 'Q1', userId: 'u1', name: 'Anita', answeredOn: expect.any(Number), choice: ['oB'], isCorrect: true })
    fake.submitAnswer('u2', { choice: [2] })
    expect(last('ANSWER_RECEIVED').data).toEqual(expect.objectContaining({ choice: ['oC'], isCorrect: false }))
    await fake.request('PUSH_QUESTION', { questionId: 'Q3', question: { type: 'SINGLE', mode: 'POLL', text: 'Feel?', options: [{ id: 'g', text: 'Good' }, { id: 'm', text: 'Meh' }] } })
    fake.submitAnswer('u1', { choice: [0] })
    expect(last('ANSWER_RECEIVED').data).toEqual(expect.objectContaining({ choice: ['g'], isCorrect: null }))
    await fake.request('PUSH_QUESTION', { questionId: 'Q4', question: { type: 'WORD_CLOUD', text: 'Words', options: [] } })
    fake.submitAnswer('u1', { words: ['Agile'] })
    expect(last('ANSWER_RECEIVED').data).toEqual(expect.objectContaining({ words: ['Agile'] }))
    await fake.request('PUSH_QUESTION', { questionId: 'Q5', question: { type: 'TEXT', text: 'Why', options: [] } })
    fake.submitAnswer('u1', { text: 'Because' })
    expect(last('ANSWER_RECEIVED').data).toEqual({ pushId: 'push-4', questionId: 'Q5', userId: 'u1', name: 'Anita', answeredOn: expect.any(Number) })
  })

  it('rebuilds who responded per option in SESSION_STATE responderGroups, and responders for the other types', async () => {
    make({ features: { respondents: true }, participants: [{ userId: 'u1', name: 'Anita', connected: true }, { userId: 'u2', name: 'Rahul', connected: true }] })
    await fake.request('PUSH_QUESTION', { ...singleBody, question: { ...singleBody.question, type: 'MULTI', correctOptionIds: ['oA', 'oB'] } })
    fake.submitAnswer('u1', { choice: [0, 1] })
    fake.submitAnswer('u2', { choice: [1, 2] })
    const groups = fake.sessionState().data.currentPush.responderGroups
    expect(groups.map((group: any) => [group.optionId, group.label, group.text, group.correct, group.count])).toEqual([
      ['oA', 'A', 'A', true, 1], ['oB', 'B', 'B', true, 2], ['oC', 'C', 'C', false, 1],
    ])
    expect(groups[1].respondents).toEqual([
      { userId: 'u1', name: 'Anita', answeredOn: expect.any(Number), choice: ['oA', 'oB'], isCorrect: true },
      { userId: 'u2', name: 'Rahul', answeredOn: expect.any(Number), choice: ['oB', 'oC'], isCorrect: false },
    ])
    await fake.request('PUSH_QUESTION', { questionId: 'Q4', question: { type: 'WORD_CLOUD', text: 'Words', options: [] } })
    fake.submitAnswer('u1', { words: ['lean'] })
    const cloud = fake.sessionState().data.currentPush
    expect(cloud.responderGroups).toBeUndefined()
    expect(cloud.responders).toEqual([{ userId: 'u1', name: 'Anita', answeredOn: expect.any(Number), words: ['lean'] }])
  })

  it('leaves out respondents and pushes without their features', async () => {
    make()
    await fake.request('PUSH_QUESTION', singleBody)
    const state = fake.sessionState().data
    expect(state.currentPush.respondents).toBeUndefined()
    expect(state.currentPush.responderGroups).toBeUndefined()
    expect(state.currentPush.responders).toBeUndefined()
    expect(state.pushes).toBeUndefined()
  })

  it('counts the pushes in END_SESSION_RESULT', async () => {
    make()
    await fake.request('PUSH_QUESTION', singleBody)
    const reply = await fake.request('END_SESSION')
    expect(reply.data).toEqual({ pushed: 1, participants: 0 })
    expect(events()).toContain('SESSION_ENDED')
  })
})
