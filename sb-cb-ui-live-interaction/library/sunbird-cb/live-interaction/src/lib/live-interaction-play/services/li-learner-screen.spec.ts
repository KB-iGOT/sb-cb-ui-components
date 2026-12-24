import { LiLearnerScreen, LiSubmission } from '../models/li-learner.model'
import { LiPlayQuestion, LiPush } from '../models/li-play.model'
import {
  liAwaitsReveal,
  LiLearnerScreenInput,
  liAnswerValid,
  liCanAnswer,
  liHasAnswered,
  liIsNotEnrolled,
  liJoinRefusal,
  liLearnerScreen,
  liPipView,
  liSubmissionResult,
  liSubmitAnswerBody,
} from './li-learner-screen'

const PUSH: LiPush = { pushId: 'p1', questionId: 'Q1', type: 'SINGLE', answersOpen: true, options: ['a', 'b'] }

function input(change: Partial<LiLearnerScreenInput> = {}, state: Partial<LiLearnerScreenInput['state']> = {}): LiLearnerScreenInput {
  return {
    open: true,
    joined: true,
    statusLookup: true,
    preStatus: null,
    joinProblem: null,
    submission: null,
    ...change,
    state: {
      connection: 'open', connectionProblem: null, status: 'LIVE', push: null,
      resultsShown: false, revealed: false, myAnswer: null,
      ...state,
    },
  }
}

function recorded(pushId = 'p1'): LiSubmission {
  return { pushId, status: 'RECORDED', answer: { choice: ['0'] } }
}

describe('liLearnerScreen', () => {
  it('is idle with nothing open', () => {
    expect(liLearnerScreen(input({ open: false }))).toBe('idle')
  })

  describe('before Join', () => {
    const before = (preStatus: any, statusLookup = true) => liLearnerScreen(input({ joined: false, preStatus, statusLookup }))

    it('WAITING → Not started', () => expect(before('WAITING')).toBe('not-started'))
    it('LIVE → Started, not joined', () => expect(before('LIVE')).toBe('started'))
    it('PAUSED → Started, not joined', () => expect(before('PAUSED')).toBe('started'))
    it('ENDED → Ended', () => expect(before('ENDED')).toBe('ended'))
    it('lookup not answered yet → connecting', () => expect(before(null)).toBe('connecting'))
    it('no lookup (no B10) → Join is offered', () => expect(before(null, false)).toBe('started'))
  })

  describe('joined', () => {
    it('no SESSION_STATE yet → connecting', () => {
      expect(liLearnerScreen(input({}, { status: null, connection: 'connecting' }))).toBe('connecting')
    })

    it('WAITING → Not started (joined before the coordinator began)', () => {
      expect(liLearnerScreen(input({}, { status: 'WAITING' }))).toBe('not-started')
    })

    it('LIVE, no push → Waiting for the first question', () => {
      expect(liLearnerScreen(input())).toBe('waiting')
    })

    it('a push with answers open → Question open', () => {
      expect(liLearnerScreen(input({}, { push: PUSH }))).toBe('question')
    })

    it('PAUSED keeps the question on screen (the banner shows over it)', () => {
      expect(liLearnerScreen(input({}, { status: 'PAUSED', push: PUSH }))).toBe('question')
    })

    it('answered (this client) → Response recorded', () => {
      expect(liLearnerScreen(input({ submission: recorded() }, { push: PUSH }))).toBe('recorded')
    })

    it('answered (myAnswer after a reconnect) → Response recorded', () => {
      expect(liLearnerScreen(input({}, { push: PUSH, myAnswer: { status: 'RECORDED' } }))).toBe('recorded')
    })

    it('an answer to an older push does not count', () => {
      expect(liLearnerScreen(input({ submission: recorded('p0') }, { push: PUSH }))).toBe('question')
    })

    it('answers closed, not answered → Time\'s up', () => {
      expect(liLearnerScreen(input({}, { push: { ...PUSH, answersOpen: false } }))).toBe('times-up')
    })

    it('answers closed after answering → still Response recorded', () => {
      expect(liLearnerScreen(input({ submission: recorded() }, { push: { ...PUSH, answersOpen: false } }))).toBe('recorded')
    })

    it('results shown on a poll, word cloud or open-ended question → Results shown only with the coordinator\'s Reveal', () => {
      const poll: LiPush = { ...PUSH, mode: 'POLL' }
      const closed: LiPush = { ...poll, answersOpen: false }
      const final = { resultsShown: true, resultsFinal: true }
      expect(liLearnerScreen(input({ submission: recorded() }, { push: closed, ...final }))).toBe('results')
      expect(liLearnerScreen(input({}, { push: closed, ...final }))).toBe('results')
      expect(liLearnerScreen(input({ submission: recorded() }, { push: { ...closed, type: 'WORD_CLOUD' }, ...final })))
        .toBe('results')
    })

    it('open-ended: its answers come with the Reveal (REVEAL_ANSWER), not with results shown', () => {
      const text: LiPush = { ...PUSH, type: 'TEXT', answersOpen: false }
      const final = { resultsShown: true, resultsFinal: true }
      expect(liLearnerScreen(input({ submission: recorded() }, { push: text, ...final }))).toBe('recorded')
      expect(liLearnerScreen(input({}, { push: text, ...final }))).toBe('times-up')
      expect(liLearnerScreen(input({ submission: recorded() }, { push: text, ...final, revealed: true }))).toBe('revealed')
      expect(liLearnerScreen(input({}, { push: text, ...final, revealed: true }))).toBe('revealed')
      // live results off: the reveal stays hidden
      expect(liLearnerScreen(input({ submission: recorded() }, { push: text, revealed: true }))).toBe('recorded')
    })

    it('results shown on a poll, word cloud or open-ended question, not revealed → Response recorded / Time\'s up', () => {
      const poll: LiPush = { ...PUSH, mode: 'POLL' }
      expect(liLearnerScreen(input({ submission: recorded() }, { push: poll, resultsShown: true }))).toBe('recorded')
      expect(liLearnerScreen(input({}, { push: { ...poll, answersOpen: false }, resultsShown: true }))).toBe('times-up')
      expect(liLearnerScreen(input({ submission: recorded() }, { push: { ...PUSH, type: 'WORD_CLOUD' }, resultsShown: true })))
        .toBe('recorded')
      expect(liLearnerScreen(input({ submission: recorded() }, { push: { ...PUSH, type: 'TEXT' }, resultsShown: true })))
        .toBe('recorded')
    })

    it('liAwaitsReveal: single / multiple choice that is not a poll, and open-ended', () => {
      expect(liAwaitsReveal(null)).toBe(false)
      expect(liAwaitsReveal({ ...PUSH, mode: 'GRADED' })).toBe(true)
      expect(liAwaitsReveal({ ...PUSH, type: 'MULTI' })).toBe(true)
      expect(liAwaitsReveal({ ...PUSH, mode: 'POLL' })).toBe(false)
      expect(liAwaitsReveal({ ...PUSH, type: 'WORD_CLOUD' })).toBe(false)
      expect(liAwaitsReveal({ ...PUSH, type: 'TEXT' })).toBe(true)
    })

    it('results shown on a question with a correct answer, not revealed → Response recorded / Time\'s up, no results', () => {
      const graded: LiPush = { ...PUSH, mode: 'GRADED' }
      expect(liLearnerScreen(input({ submission: recorded() }, { push: graded, resultsShown: true }))).toBe('recorded')
      expect(liLearnerScreen(input({}, { push: { ...graded, answersOpen: false }, resultsShown: true }))).toBe('times-up')
      expect(liLearnerScreen(input({ submission: recorded() }, { push: { ...graded, type: 'MULTI' }, resultsShown: true })))
        .toBe('recorded')
      // no mode on the push: treated as revealable
      expect(liLearnerScreen(input({ submission: recorded() }, { push: PUSH, resultsShown: true }))).toBe('recorded')
    })

    it('revealed → Revealed (over results)', () => {
      expect(liLearnerScreen(input({ submission: recorded() }, { push: PUSH, resultsShown: true, revealed: true })))
        .toBe('revealed')
      expect(liLearnerScreen(input({}, { push: { ...PUSH, answersOpen: false }, resultsShown: true, revealed: true })))
        .toBe('revealed')
    })

    it('results shown or revealed while answers are open, not answered → still the Question', () => {
      expect(liLearnerScreen(input({}, { push: PUSH, resultsShown: true }))).toBe('question')
      expect(liLearnerScreen(input({}, { push: PUSH, resultsShown: true, revealed: true }))).toBe('question')
      expect(liLearnerScreen(input({ submission: recorded('p0') }, { push: PUSH, resultsShown: true }))).toBe('question')
    })

    it('revealed while results are not shown on learners\' devices → no reveal on the learner\'s screen', () => {
      expect(liLearnerScreen(input({ submission: recorded() }, { push: { ...PUSH, answersOpen: false }, revealed: true })))
        .toBe('recorded')
      expect(liLearnerScreen(input({}, { push: { ...PUSH, answersOpen: false }, revealed: true }))).toBe('times-up')
    })

    it('ENDED → Ended', () => {
      expect(liLearnerScreen(input({}, { status: 'ENDED', push: PUSH }))).toBe('ended')
    })

    it('reconnecting → Reconnecting, over whatever was showing', () => {
      expect(liLearnerScreen(input({}, { push: PUSH, connection: 'reconnecting' }))).toBe('reconnecting')
    })

    it('retries used up → Connection lost', () => {
      expect(liLearnerScreen(input({}, { connection: 'closed', connectionProblem: 'UNREACHABLE' }))).toBe('lost')
    })

    it('no join code → Connection lost', () => {
      expect(liLearnerScreen(input({ joinProblem: 'UNREACHABLE' }, { status: null }))).toBe('lost')
    })
  })

  it('not enrolled wins over everything', () => {
    expect(liLearnerScreen(input({ joinProblem: 'NOT_ENROLLED' }, { connectionProblem: 'UNREACHABLE' }))).toBe('not-enrolled')
  })

  it('a full session (4429) shows Full', () => {
    expect(liLearnerScreen(input({}, { connection: 'closed', connectionProblem: 'FULL' }))).toBe('full')
  })
})

describe('liPipView', () => {
  const cases: [LiLearnerScreen, boolean, string | null][] = [
    ['not-started', false, 'not-started'],
    ['not-started', true, 'not-started'],
    ['connecting', false, 'not-started'],
    ['connecting', true, 'generic'],
    ['started', false, 'generic'],
    ['waiting', true, 'generic'],
    ['results', true, 'generic'],
    ['revealed', true, 'generic'],
    ['question', true, 'question'],
    ['recorded', true, 'answered'],
    ['times-up', true, 'times-up'],
    ['reconnecting', true, 'reconnecting'],
    ['lost', true, 'lost'],
    ['ended', true, 'ended'],
    ['idle', false, null],
    ['not-enrolled', true, null],
    ['full', true, null],
  ]
  cases.forEach(([screen, joined, view]) => {
    it(`${screen}${joined ? ' (joined)' : ''} → ${view}`, () => {
      expect(liPipView(screen, joined)).toBe(view)
    })
  })
})

describe('liHasAnswered', () => {
  it('counts NOT_RECORDED ALREADY_ANSWERED as answered', () => {
    expect(liHasAnswered(PUSH, { pushId: 'p1', status: 'NOT_RECORDED', reason: 'ALREADY_ANSWERED', answer: {} }, null)).toBe(true)
  })

  it('does not count a failed send', () => {
    expect(liHasAnswered(PUSH, { pushId: 'p1', status: 'NOT_RECORDED', reason: 'ANSWERS_STOPPED', answer: {} }, null)).toBe(false)
    expect(liHasAnswered(PUSH, { pushId: 'p1', status: 'SENDING', answer: {} }, null)).toBe(false)
  })

  it('is false without a push', () => {
    expect(liHasAnswered(null, recorded(), { status: 'RECORDED' })).toBe(false)
  })
})

describe('liCanAnswer', () => {
  it('only on an open question, not paused, not while sending', () => {
    expect(liCanAnswer('question', 'LIVE', null, 'p1')).toBe(true)
    expect(liCanAnswer('question', 'PAUSED', null, 'p1')).toBe(false)
    expect(liCanAnswer('recorded', 'LIVE', null, 'p1')).toBe(false)
    expect(liCanAnswer('question', 'LIVE', { pushId: 'p1', status: 'SENDING', answer: {} }, 'p1')).toBe(false)
    // a failed send can be tried again while answers are open
    expect(liCanAnswer('question', 'LIVE', { pushId: 'p1', status: 'NOT_RECORDED', reason: 'TIMEOUT', answer: {} }, 'p1')).toBe(true)
  })
})

describe('liAnswerValid', () => {
  const question = (change: Partial<LiPlayQuestion>): LiPlayQuestion => ({
    index: 0, questionId: 'Q1', type: 'SINGLE', text: '', options: [], correctIds: [], graded: false, ...change,
  })

  it('SINGLE needs exactly one choice', () => {
    expect(liAnswerValid(question({ type: 'SINGLE' }), { choice: ['0'] })).toBe(true)
    expect(liAnswerValid(question({ type: 'SINGLE' }), { choice: ['0', '1'] })).toBe(false)
    expect(liAnswerValid(question({ type: 'SINGLE' }), { choice: [] })).toBe(false)
  })

  it('MULTI needs at least one choice', () => {
    expect(liAnswerValid(question({ type: 'MULTI' }), { choice: ['0', '2'] })).toBe(true)
    expect(liAnswerValid(question({ type: 'MULTI' }), {})).toBe(false)
  })

  it('WORD_CLOUD takes one word, no spaces, within maxChars', () => {
    const cloud = question({ type: 'WORD_CLOUD', maxChars: 10 })
    expect(liAnswerValid(cloud, { words: ['trust'] })).toBe(true)
    expect(liAnswerValid(cloud, { words: [] })).toBe(false)
    expect(liAnswerValid(cloud, { words: ['a', 'b'] })).toBe(false)
    expect(liAnswerValid(cloud, { words: ['a b'] })).toBe(false)
    expect(liAnswerValid(cloud, { words: [' trust'] })).toBe(false)
    expect(liAnswerValid(cloud, { words: ['trust\t'] })).toBe(false)
    expect(liAnswerValid(cloud, { words: ['  '] })).toBe(false)
    expect(liAnswerValid(cloud, { words: ['accountability'] })).toBe(false)
  })

  it('TEXT needs some text within maxChars', () => {
    const text = question({ type: 'TEXT', maxChars: 5 })
    expect(liAnswerValid(text, { text: 'yes' })).toBe(true)
    expect(liAnswerValid(text, { text: '   ' })).toBe(false)
    expect(liAnswerValid(text, { text: 'too long' })).toBe(false)
  })

  it('TEXT with a 300-character limit takes 300 and refuses 301', () => {
    const text = question({ type: 'TEXT', maxChars: 300 })
    expect(liAnswerValid(text, { text: 'a'.repeat(300) })).toBe(true)
    expect(liAnswerValid(text, { text: 'a'.repeat(301) })).toBe(false)
  })

  it('nothing without a question', () => {
    expect(liAnswerValid(null, { choice: ['0'] })).toBe(false)
  })
})

describe('liSubmitAnswerBody (protocol §5.6)', () => {
  it('carries the pushId and only the given field, trimmed', () => {
    expect(liSubmitAnswerBody(PUSH, { choice: ['o2'] })).toEqual({ pushId: 'p1', choice: ['o2'] })
    expect(liSubmitAnswerBody(PUSH, { words: [' trust ', '', 'care'] })).toEqual({ pushId: 'p1', words: ['trust', 'care'] })
    expect(liSubmitAnswerBody({ pushId: 'p2', answersOpen: true }, { text: ' hi ' })).toEqual({ pushId: 'p2', text: 'hi' })
  })
})

describe('liSubmissionResult (protocol §3.2: the status on the frame, the reason in error.code)', () => {
  it('reads the frame', () => {
    expect(liSubmissionResult({ event: 'SUBMIT_ANSWER_RESULT', status: 'RECORDED', data: { pushId: 'P-1' } }))
      .toEqual({ status: 'RECORDED' })
    expect(liSubmissionResult({ event: 'SUBMIT_ANSWER_RESULT', status: 'NOT_RECORDED', error: { code: 'ALREADY_ANSWERED' }, data: { pushId: 'P-1' } }))
      .toEqual({ status: 'NOT_RECORDED', reason: 'ALREADY_ANSWERED' })
    expect(liSubmissionResult({ status: 'NOT_RECORDED', error: { code: 'ANSWERS_STOPPED', message: 'closed' } }))
      .toEqual({ status: 'NOT_RECORDED', reason: 'ANSWERS_STOPPED' })
  })

  it('still reads the older shape (status and reason in data)', () => {
    expect(liSubmissionResult({ status: 'OK', data: { status: 'RECORDED' } })).toEqual({ status: 'RECORDED' })
    expect(liSubmissionResult({ data: { status: 'NOT_RECORDED', reason: 'ALREADY_ANSWERED' } }))
      .toEqual({ status: 'NOT_RECORDED', reason: 'ALREADY_ANSWERED' })
    expect(liSubmissionResult(null)).toEqual({ status: 'NOT_RECORDED' })
  })
})

describe('liJoinRefusal (validate errors, protocol §1.2)', () => {
  const envelope = (status: number, err: string) => ({ status, error: { params: { status: 'failed', err } } })

  it('reads the platform envelope', () => {
    expect(liJoinRefusal(envelope(403, 'RTS_NOT_ENROLLED'))).toBe('NOT_ENROLLED')
    expect(liJoinRefusal(envelope(403, 'RTS_FORBIDDEN'))).toBe('NOT_ENROLLED')
    expect(liJoinRefusal(envelope(409, 'RTS_SESSION_NOT_LIVE'))).toBe('NOT_LIVE')
    expect(liJoinRefusal(envelope(409, 'RTS_RUN_ENDED'))).toBe('ENDED')
    expect(liJoinRefusal(envelope(409, 'RTS_BATCH_CLOSED'))).toBe('ENDED')
  })

  it('anything else is worth retrying', () => {
    expect(liJoinRefusal(envelope(503, 'RTS_TRY_AGAIN'))).toBeNull()
    expect(liJoinRefusal({ status: 0 })).toBeNull()
    expect(liJoinRefusal(null)).toBeNull()
  })
})

describe('liIsNotEnrolled', () => {
  it('knows a 403 and NOT_ENROLLED in the usual places', () => {
    expect(liIsNotEnrolled({ status: 403 })).toBe(true)
    expect(liIsNotEnrolled({ code: 'NOT_ENROLLED' })).toBe(true)
    expect(liIsNotEnrolled({ status: 400, error: { code: 'NOT_ENROLLED' } })).toBe(true)
    expect(liIsNotEnrolled({ error: { params: { err: 'NOT_ENROLLED' } } })).toBe(true)
    expect(liIsNotEnrolled({ status: 500 })).toBe(false)
    expect(liIsNotEnrolled(null)).toBe(false)
  })
})
