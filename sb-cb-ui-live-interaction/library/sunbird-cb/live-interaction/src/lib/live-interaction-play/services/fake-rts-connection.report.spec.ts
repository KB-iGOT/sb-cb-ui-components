import { LiPerson } from '../models/li-play.model'
import { FakeRtsConnection } from './fake-rts-connection'

const people: LiPerson[] = [
  { userId: 'u1', name: 'Anita Sharma', connected: true, code: 'KY-31077', avatarUrl: 'a.png' },
  { userId: 'u2', name: 'Rahul Verma', connected: true },
  { userId: 'u3', name: 'Priya Nair', connected: true },
]

const single = { questionId: 'Q1', question: { type: 'SINGLE', text: 'Pick one', options: ['A', 'B', 'C'], correct: [1] } }
const multi = { questionId: 'Q2', question: { type: 'MULTI', text: 'Pick some', options: ['A', 'B', 'C'], correct: [0, 2] } }
const poll = { questionId: 'Q3', question: { type: 'SINGLE', text: 'Feel?', options: ['Good', 'Meh'] } }
const cloud = { questionId: 'Q4', question: { type: 'WORD_CLOUD', text: 'A word?', options: [], maxChars: 30 } }
const text = { questionId: 'Q5', question: { type: 'TEXT', text: 'Why?', options: [], maxChars: 300 } }

describe('FakeRtsConnection: report and respondents', () => {
  let fake: FakeRtsConnection

  afterEach(() => {
    if (fake) {
      fake.close()
    }
    jest.useRealTimers()
  })

  /** a run over five questions, then END_SESSION */
  async function simulatedRun(): Promise<void> {
    jest.useFakeTimers({ now: 1000000 })
    fake = new FakeRtsConnection({ status: 'LIVE', participants: people })
    fake.connect('ABC123')

    await fake.request('PUSH_QUESTION', single)
    fake.submitAnswer('u1', { choice: [1] })
    fake.submitAnswer('u2', { choice: [0] })
    fake.submitAnswer('u3', { choice: [1] })

    await fake.request('PUSH_QUESTION', multi)
    fake.submitAnswer('u1', { choice: [0, 2] })
    fake.submitAnswer('u2', { choice: [0] })
    fake.submitAnswer('u3', { choice: [2, 0, 2] })

    await fake.request('PUSH_QUESTION', poll)
    fake.submitAnswer('u2', { choice: [1] })

    await fake.request('PUSH_QUESTION', cloud)
    fake.submitAnswer('u1', { words: ['Design', 'users'] })
    fake.submitAnswer('u2', { words: [' design '] })

    await fake.request('PUSH_QUESTION', text)
    fake.submitAnswer('u3', { text: 'More examples' })

    await fake.request('END_SESSION', {})
  }

  it('reports every pushed question in form order after END_SESSION, with correctCount from the answer key', async () => {
    await simulatedRun()
    expect(fake.status).toBe('ENDED')
    expect(fake.report()).toEqual({
      roomId: 'room-fake',
      endedAt: 1000000,
      questions: [
        { questionIndex: 0, total: 3, counts: [1, 2, 0], correctCount: 2 },
        // MULTI is correct only with exactly the key: u1 and u3 (whose repeat of option 3 counts once)
        { questionIndex: 1, total: 3, counts: [3, 0, 2], correctCount: 2 },
        { questionIndex: 2, total: 1, counts: [0, 1] },
        { questionIndex: 3, total: 2, words: [['design', 2], ['users', 1]] },
        { questionIndex: 4, total: 1, textAnswers: [{ text: 'More examples', answeredAt: 1000000 }] },
      ],
    })
  })

  it('keeps the answers of a closed question and leaves out questions that never ran', async () => {
    jest.useFakeTimers({ now: 5000 })
    fake = new FakeRtsConnection({ status: 'LIVE', participants: people })
    fake.connect('ABC123')
    await fake.request('PUSH_QUESTION', { ...single, questionId: 'Q3' })
    fake.submitAnswer('u1', { choice: [2] })
    await fake.request('STOP_ANSWERS', {})
    expect(fake.submitAnswer('u2', { choice: [1] })).toBe(false)
    await fake.request('PUSH_QUESTION', text)
    expect(fake.report()).toEqual({
      roomId: 'room-fake',
      questions: [
        { questionIndex: 2, total: 1, counts: [0, 0, 1], correctCount: 0 },
        { questionIndex: 4, total: 0, textAnswers: [] },
      ],
    })
  })

  it('reads the question index from questionId when the push has no questionIndex', async () => {
    fake = new FakeRtsConnection({ status: 'LIVE', participants: people })
    fake.connect('ABC123')
    await fake.request('PUSH_QUESTION', { questionId: 'Q7', question: poll.question })
    await fake.request('PUSH_QUESTION', { questionIndex: 1, questionId: 'other', question: poll.question })
    expect(fake.report().questions.map(question => question.questionIndex)).toEqual([1, 6])
  })

  it('is empty before any push', () => {
    fake = new FakeRtsConnection()
    expect(fake.report()).toEqual({ roomId: 'room-fake', questions: [] })
    expect(fake.respondents(0)).toEqual([])
  })

  it('lists who chose an option, in answer order, with avatar and ID when known', async () => {
    await simulatedRun()
    expect(fake.respondents(0, 1)).toEqual([
      { userId: 'u1', name: 'Anita Sharma', joinedAt: 1000000, connected: true, avatarUrl: 'a.png', code: 'KY-31077' },
      { userId: 'u3', name: 'Priya Nair', joinedAt: 1000000, connected: true },
    ])
    expect(fake.respondents(0, 0).map(person => person.userId)).toEqual(['u2'])
    expect(fake.respondents(0, 2)).toEqual([])
    expect(fake.respondents(1, 0).map(person => person.userId)).toEqual(['u1', 'u2', 'u3'])
    expect(fake.respondents(1, 2).map(person => person.userId)).toEqual(['u1', 'u3'])
  })

  it('lists everyone who responded without an option (word cloud, open-ended), and nobody for a question not run', async () => {
    await simulatedRun()
    expect(fake.respondents(3).map(person => person.userId)).toEqual(['u1', 'u2'])
    expect(fake.respondents(4).map(person => person.name)).toEqual(['Priya Nair'])
    expect(fake.respondents(9)).toEqual([])
  })

  it('marks a respondent who has since left as not connected', async () => {
    await simulatedRun()
    fake.removeParticipant('u2')
    expect(fake.respondents(2)).toEqual([{ userId: 'u2', name: 'Rahul Verma', joinedAt: 1000000, connected: false }])
  })

  it('keeps the SESSION_STATE respondents to who and when (no answers in the frame)', async () => {
    fake = new FakeRtsConnection({ status: 'LIVE', participants: people, features: { respondents: true } })
    fake.connect('ABC123')
    await fake.request('PUSH_QUESTION', single)
    fake.submitAnswer('u1', { choice: [1] })
    expect(fake.sessionState().data.currentPush.respondents).toEqual([
      { userId: 'u1', name: 'Anita Sharma', answeredAt: expect.any(Number) },
    ])
  })
})
