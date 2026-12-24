import { LiPlayState, RtsFrame } from '../models/li-play.model'
import { LI_PLAY_INITIAL_STATE, RtsSessionStore, liPlayReducer } from './rts-session.store'

function reduce(frames: RtsFrame[], state: LiPlayState = LI_PLAY_INITIAL_STATE): LiPlayState {
  return frames.reduce((current, frame) => liPlayReducer(current, frame), state)
}

const live: RtsFrame = {
  event: 'SESSION_STATE', roomId: 'r1', ts: 1000,
  data: { role: 'COORDINATOR', status: 'LIVE', connected: 3, participants: [], currentPush: null },
}

const pushed = (pushId: string, questionId: string, extra: any = {}): RtsFrame => ({
  event: 'PUSH_QUESTION_RESULT', requestId: 'pc-1', status: 'OK', ts: 2000,
  data: { pushId, questionId, endsAt: 32000, answersOpen: true, ...extra },
})

describe('liPlayReducer: the Question Deck', () => {
  it('takes the pushing socket\'s PUSH_QUESTION_RESULT as the live question', () => {
    const state = reduce([live, pushed('p1', 'Q1')])
    expect(state.push).toEqual({ pushId: 'p1', questionId: 'Q1', questionIndex: 0, endsAt: 32000, answersOpen: true })
    expect(state.pushes).toEqual([])
  })

  it('keeps the state on a failed PUSH_QUESTION_RESULT', () => {
    const failed: RtsFrame = { event: 'PUSH_QUESTION_RESULT', requestId: 'pc-1', status: 'ERROR', error: { code: 'NOT_LIVE' } }
    expect(reduce([live, failed]).push).toBeNull()
  })

  it('merges QUESTION_PUSHED for the same push without clearing its results', () => {
    const state = reduce([
      live,
      pushed('p1', 'Q1'),
      { event: 'LIVE_RESULTS', data: { pushId: 'p1', total: 2, counts: [2, 0] } },
      { event: 'QUESTION_PUSHED', data: { pushId: 'p1', type: 'SINGLE', text: 'Q?', options: ['A', 'B'], answersOpen: true } },
    ])
    expect(state.push).toEqual(expect.objectContaining({ pushId: 'p1', type: 'SINGLE', text: 'Q?', questionIndex: 0 }))
    expect(state.results).toEqual({ total: 2, counts: [2, 0] })
  })

  it('moves the previous push to pushes with its last results, and clears everything for the new one', () => {
    const state = reduce([
      live,
      pushed('p1', 'Q1'),
      { event: 'LIVE_STATS', data: { pushId: 'p1', connected: 3, answered: 2 } },
      { event: 'LIVE_RESULTS', data: { pushId: 'p1', total: 2, counts: [1, 1] } },
      { event: 'ANSWER_RECEIVED', data: { pushId: 'p1', userId: 'u1', name: 'Anita', answeredAt: 2500 } },
      { event: 'RESULTS_SHOWN', data: { pushId: 'p1' } },
      { event: 'ANSWER_REVEALED', data: { pushId: 'p1', correct: [1] } },
      { ...pushed('p2', 'Q2'), ts: 9000 },
    ])
    expect(state.push!.pushId).toBe('p2')
    expect(state.results).toBeNull()
    expect(state.responded).toBe(0)
    expect(state.respondents).toEqual([])
    expect(state.revealed).toBe(false)
    expect(state.resultsShown).toBe(false)
    expect(state.correct).toBeNull()
    expect(state.pushes).toEqual([{
      pushId: 'p1', questionId: 'Q1', questionIndex: 0, closedAt: 9000, total: 2,
      results: { total: 2, counts: [1, 1] }, textAnswers: [],
      respondents: [{ userId: 'u1', name: 'Anita', connected: true, joinedAt: 2500 }],
      revealed: true, correct: ['1'],
    }])
  })

  it('closes and reopens answers with the new end time', () => {
    const stopped = reduce([live, pushed('p1', 'Q1'), { event: 'ANSWERS_STOPPED', data: { pushId: 'p1', reason: 'TIMER' } }])
    expect(stopped.push).toEqual(expect.objectContaining({ answersOpen: false, closedReason: 'TIMER', endsAt: 32000 }))
    const resumed = liPlayReducer(stopped, { event: 'ANSWERS_RESUMED', data: { pushId: 'p1', endsAt: 99000 } })
    expect(resumed.push).toEqual(expect.objectContaining({ answersOpen: true, endsAt: 99000 }))
    const noLimit = liPlayReducer(stopped, { event: 'ANSWERS_RESUMED', data: { pushId: 'p1', endsAt: null } })
    expect(noLimit.push!.endsAt).toBeNull()
  })

  it('drops the deadline when a resume has no endsAt (the server leaves null fields out): no time limit', () => {
    const open = reduce([live, pushed('p1', 'Q1')])
    expect(open.push!.endsAt).toBe(32000)
    const off = liPlayReducer(open, { event: 'ANSWERS_RESUMED', data: { pushId: 'p1' } })
    expect(off.push).toEqual(expect.objectContaining({ answersOpen: true, endsAt: null }))
  })

  it('ignores events for another push', () => {
    const state = reduce([
      live,
      pushed('p1', 'Q1'),
      { event: 'ANSWERS_STOPPED', data: { pushId: 'old' } },
      { event: 'LIVE_RESULTS', data: { pushId: 'old', total: 9, counts: [9] } },
      { event: 'ANSWER_REVEALED', data: { pushId: 'old', correct: [0] } },
      { event: 'LIVE_STATS', data: { pushId: 'old', answered: 9, connected: 4 } },
    ])
    expect(state.push!.answersOpen).toBe(true)
    expect(state.results).toBeNull()
    expect(state.revealed).toBe(false)
    expect(state.responded).toBe(0)
    expect(state.connected).toBe(4)
  })

  it('changes the end time on TIMER_UPDATED (B7), null for no limit', () => {
    const state = reduce([live, pushed('p1', 'Q1'), { event: 'TIMER_UPDATED', data: { pushId: 'p1', endsAt: 50000 } }])
    expect(state.push!.endsAt).toBe(50000)
    expect(liPlayReducer(state, { event: 'TIMER_UPDATED', data: { pushId: 'p1', endsAt: null } }).push!.endsAt).toBeNull()
  })

  it('counts answers from LIVE_STATS and takes results from LIVE_RESULTS', () => {
    const state = reduce([
      live, pushed('p1', 'Q1'),
      { event: 'LIVE_STATS', data: { pushId: 'p1', connected: 5, answered: 3 } },
      { event: 'LIVE_RESULTS', data: { pushId: 'p1', total: 4, counts: [3, 1] } },
    ])
    expect(state.connected).toBe(5)
    expect(state.results).toEqual({ total: 4, counts: [3, 1] })
    // the results' total is never behind the count
    expect(state.responded).toBe(4)
  })

  it('reads the top words of a word cloud into words', () => {
    const state = reduce([live, pushed('p1', 'Q4'), { event: 'LIVE_RESULTS', data: { pushId: 'p1', total: 2, top: [{ word: 'flow', count: 2 }] } }])
    expect(state.results).toEqual({ total: 2, words: [['flow', 2]] })
  })

  it('shows results on RESULTS_SHOWN and hides them on RESULTS_HIDDEN (B12)', () => {
    const shown = reduce([live, pushed('p1', 'Q1'), { event: 'RESULTS_SHOWN', data: { pushId: 'p1', results: { total: 1, counts: [1] } } }])
    expect(shown.resultsShown).toBe(true)
    expect(shown.results).toEqual({ total: 1, counts: [1] })
    expect(liPlayReducer(shown, { event: 'RESULTS_HIDDEN', data: { pushId: 'p1' } }).resultsShown).toBe(false)
  })

  it('reveals the answer key on ANSWER_REVEALED', () => {
    const state = reduce([live, pushed('p1', 'Q1'), { event: 'ANSWER_REVEALED', data: { pushId: 'p1', correct: [0, 2] } }])
    expect(state.revealed).toBe(true)
    expect(state.correct).toEqual(['0', '2'])
  })

  it('marks RESULTS_HIDDEN after the reveal (revealHidden), and clears it on RESULTS_SHOWN, a new reveal or push', () => {
    const revealed = reduce([live, pushed('p1', 'Q1'), { event: 'ANSWER_REVEALED', data: { pushId: 'p1', correct: [0] } }])
    expect(revealed.revealHidden).toBe(false)
    const hidden = liPlayReducer(revealed, { event: 'RESULTS_HIDDEN', data: { pushId: 'p1' } })
    expect(hidden.revealHidden).toBe(true)
    expect(liPlayReducer(hidden, { event: 'RESULTS_SHOWN', data: { pushId: 'p1', results: { total: 0, counts: [0] } } }).revealHidden)
      .toBe(false)
    expect(liPlayReducer(hidden, { event: 'ANSWER_REVEALED', data: { pushId: 'p1', correct: [0] } }).revealHidden).toBe(false)
    expect(liPlayReducer(hidden, pushed('p2', 'Q2')).revealHidden).toBe(false)
    const notRevealed = reduce([live, pushed('p1', 'Q1'), { event: 'RESULTS_HIDDEN', data: { pushId: 'p1' } }])
    expect(notRevealed.revealHidden).toBe(false)
  })

  it('keeps the newest open-ended answers first', () => {
    const state = reduce([
      live, pushed('p1', 'Q5'),
      { event: 'LIVE_TEXT_ANSWERS', data: { pushId: 'p1', items: [{ name: 'A', text: 'one' }, { name: 'B', text: 'two' }] } },
      { event: 'LIVE_TEXT_ANSWERS', data: { pushId: 'p1', items: [{ name: 'C', text: 'three', answeredAt: 7 }] } },
      { event: 'LIVE_TEXT_ANSWERS', data: { pushId: 'p1', items: [] } },
    ])
    expect(state.textAnswers.map(answer => answer.text)).toEqual(['three', 'two', 'one'])
    expect(state.textAnswers[0]).toEqual({ name: 'C', text: 'three', answeredAt: 7 })
  })

  it('takes an open-ended question\'s answers from ANSWER_REVEALED for a learner, newest first and without names', () => {
    const learner: RtsFrame = { ...live, data: { ...live.data, role: 'PARTICIPANT' } }
    const state = reduce([
      learner, pushed('p1', 'Q5'),
      { event: 'ANSWER_REVEALED', data: { pushId: 'p1', answers: [{ text: 'one' }, { text: 'two' }] } },
    ])
    expect(state.revealed).toBe(true)
    expect(state.textAnswers.map(answer => answer.text)).toEqual(['two', 'one'])
    expect(state.textAnswers.some(answer => !!answer.name)).toBe(false)
  })

  it('keeps the coordinator\'s named open-ended answers on ANSWER_REVEALED', () => {
    const state = reduce([
      live, pushed('p1', 'Q5'),
      { event: 'LIVE_TEXT_ANSWERS', data: { pushId: 'p1', items: [{ name: 'A', text: 'one' }] } },
      { event: 'ANSWER_REVEALED', data: { pushId: 'p1', answers: [{ text: 'one' }] } },
    ])
    expect(state.revealed).toBe(true)
    expect(state.textAnswers).toEqual([expect.objectContaining({ name: 'A', text: 'one' })])
  })

  it('restores a learner\'s revealed open-ended answers from SESSION_STATE currentPush.answers', () => {
    const state = reduce([{
      event: 'SESSION_STATE', roomId: 'r1',
      data: {
        role: 'PARTICIPANT', status: 'LIVE',
        currentPush: {
          pushId: 'p1', questionId: 'Q5', type: 'TEXT', text: 'Any comments?', answersOpen: false,
          resultsShown: true, answerRevealed: true, answers: [{ text: 'one' }, { text: 'two' }],
        },
      },
    }])
    expect(state.textAnswers.map(answer => answer.text)).toEqual(['two', 'one'])
  })

  it('puts a respondent at the top once on ANSWER_RECEIVED (B8)', () => {
    const state = reduce([
      live, pushed('p1', 'Q1'),
      { event: 'ANSWER_RECEIVED', data: { pushId: 'p1', userId: 'u1', name: 'Anita', answeredAt: 100 } },
      { event: 'ANSWER_RECEIVED', data: { pushId: 'p1', userId: 'u2', name: 'Rahul', answeredAt: 200 } },
      { event: 'ANSWER_RECEIVED', data: { pushId: 'p1', userId: 'u1', name: 'Anita', answeredAt: 100 } },
    ])
    expect(state.respondents.map(person => [person.userId, person.joinedAt])).toEqual([['u1', 100], ['u2', 200]])
    expect(state.responded).toBe(2)
  })

  it('takes the answer time from answeredOn, as the server sends ANSWER_RECEIVED, and ignores another push', () => {
    const state = reduce([
      live, pushed('p1', 'Q1'),
      { event: 'ANSWER_RECEIVED', ts: 1797834899342, data: {
        answeredOn: 1797834899337, name: 'qa userone', pushId: 'p1', questionId: 'Q1', userId: 'u1' } },
      { event: 'ANSWER_RECEIVED', data: { answeredOn: 5, name: 'Other', pushId: 'p0', questionId: 'Q0', userId: 'u9' } },
    ])
    expect(state.respondents).toEqual([{ userId: 'u1', name: 'qa userone', connected: true, joinedAt: 1797834899337 }])
    expect(state.responded).toBe(1)
  })

  it('keeps the answer of ANSWER_RECEIVED (choice, isCorrect, words) and replaces a re-answer', () => {
    const state = reduce([
      live, pushed('p1', 'Q1'),
      { event: 'ANSWER_RECEIVED', data: { pushId: 'p1', userId: 'u1', name: 'Anita', answeredOn: 100, choice: ['o1'], isCorrect: false } },
      { event: 'ANSWER_RECEIVED', data: { pushId: 'p1', userId: 'u2', name: 'Rahul', answeredOn: 200, choice: ['o2', 'o3'], isCorrect: null } },
      { event: 'ANSWER_RECEIVED', data: { pushId: 'p1', userId: 'u3', name: 'Priya', answeredOn: 300, words: ['agile', ' lean '] } },
      { event: 'ANSWER_RECEIVED', data: { pushId: 'p1', userId: 'u1', name: 'Anita', answeredOn: 400, choice: ['o2'], isCorrect: true } },
    ])
    expect(state.respondents).toEqual([
      { userId: 'u1', name: 'Anita', connected: true, joinedAt: 400, choice: ['o2'], isCorrect: true },
      { userId: 'u3', name: 'Priya', connected: true, joinedAt: 300, words: ['agile', 'lean'] },
      { userId: 'u2', name: 'Rahul', connected: true, joinedAt: 200, choice: ['o2', 'o3'], isCorrect: null },
    ])
    expect(state.responded).toBe(3)
  })

  it('drops answer fields that are not in the protocol\'s shapes', () => {
    const state = reduce([
      live, pushed('p1', 'Q1'),
      { event: 'ANSWER_RECEIVED', data: { pushId: 'p1', userId: 'u1', name: 'Anita', choice: 'o1', isCorrect: 'yes', words: 'agile' } },
    ])
    expect(state.respondents).toEqual([{ userId: 'u1', name: 'Anita', connected: true }])
  })

  it('closes answers when the session ends', () => {
    const state = reduce([live, pushed('p1', 'Q1'), { event: 'SESSION_ENDED', data: { reason: 'COORDINATOR_ENDED' } }])
    expect(state.status).toBe('ENDED')
    expect(state.push!.answersOpen).toBe(false)
    expect(reduce([live, { event: 'END_SESSION_RESULT', requestId: 'pc-2', status: 'OK', data: {} }]).status).toBe('ENDED')
  })

  describe('the protocol\'s field names (cb-ext-rts-service §5.4, §6.1)', () => {
    const live: RtsFrame = { event: 'SESSION_STATE', roomId: 'r1', data: { status: 'LIVE' } }

    it('ANSWER_REVEALED carries correctOptionIds', () => {
      const pushed: RtsFrame = { event: 'QUESTION_PUSHED', data: { pushId: 'P-1', questionId: 'Q1', type: 'SINGLE', answersOpen: true } }
      const state = reduce([live, pushed, { event: 'ANSWER_REVEALED', data: { pushId: 'P-1', correctOptionIds: ['o2'] } }])
      expect(state.revealed).toBe(true)
      expect(state.correct).toEqual(['o2'])
    })

    it('SESSION_STATE.currentPush says answerRevealed, with correctOptionIds', () => {
      const state = reduce([{ event: 'SESSION_STATE', roomId: 'r1', data: { status: 'LIVE', currentPush: {
        pushId: 'P-1', questionId: 'Q1', type: 'SINGLE', answersOpen: false, resultsShown: true,
        answerRevealed: true, correctOptionIds: ['o2'],
      } } }])
      expect(state.revealed).toBe(true)
      expect(state.resultsShown).toBe(true)
      expect(state.correct).toEqual(['o2'])
    })

    it('SESSION_STATE after Reveal → Hide keeps revealHidden: answerRevealed with resultsShown false', () => {
      const store = new RtsSessionStore(null)
      const frame = (resultsShown: boolean): RtsFrame => ({ event: 'SESSION_STATE', roomId: 'r1', data: { status: 'LIVE', currentPush: {
        pushId: 'P-1', questionId: 'Q2', type: 'MULTI', answersOpen: false, resultsShown,
        answerRevealed: true, correctOptionIds: ['o1', 'o3'],
      } } })
      store.apply(frame(false))
      expect(store.revealHidden()).toBe(true)
      store.apply(frame(true))
      expect(store.revealHidden()).toBe(false)
      store.apply({ event: 'SESSION_STATE', roomId: 'r1', data: { status: 'LIVE', currentPush: null } })
      expect(store.revealHidden()).toBe(false)
    })

    it('a coordinator\'s answer key before the reveal is not a reveal', () => {
      const state = reduce([{ event: 'SESSION_STATE', roomId: 'r1', data: { status: 'LIVE', currentPush: {
        pushId: 'P-1', questionId: 'Q1', type: 'SINGLE', answersOpen: true, answerRevealed: false, correctOptionIds: ['o2'],
      } } }])
      expect(state.revealed).toBe(false)
    })
  })

  describe('SESSION_STATE after a reconnect', () => {
    const rebuilt = (pushes?: any[]): RtsFrame => ({
      event: 'SESSION_STATE', roomId: 'r1',
      data: {
        status: 'LIVE',
        currentPush: {
          pushId: 'p3', questionId: 'Q3', type: 'SINGLE', text: 'Q3?', options: ['A', 'B'], answersOpen: false,
          endsAt: 5000, answered: 2, revealed: false, correct: [1], resultsShown: true,
          results: { total: 2, counts: [1, 1] },
          respondents: [{ userId: 'u1', name: 'Anita', answeredAt: 10 }],
          textAnswers: [{ name: 'A', text: 'first' }, { name: 'B', text: 'second' }],
        },
        ...(pushes ? { pushes } : {}),
      },
    })

    it('restores the respondents newest first, as ANSWER_RECEIVED adds them', () => {
      const frame = rebuilt()
      frame.data.currentPush.respondents = [
        { userId: 'u1', name: 'Anita', answeredAt: 10 }, { userId: 'u2', name: 'Rahul', answeredAt: 20 },
      ]
      expect(reduce([frame]).respondents.map(person => person.userId)).toEqual(['u2', 'u1'])
    })

    it('restores them from currentPush.responders (oldest first, answeredOn), newest first', () => {
      const frame = rebuilt()
      delete frame.data.currentPush.respondents
      frame.data.currentPush.responders = [
        { userId: 'u1', name: 'Anita', answeredOn: 10 }, { userId: 'u2', name: 'Rahul', answeredOn: 20 },
      ]
      expect(reduce([frame]).respondents.map(person => [person.userId, person.name, person.joinedAt]))
        .toEqual([['u2', 'Rahul', 20], ['u1', 'Anita', 10]])
    })

    it('restores them from currentPush.responderGroups: one entry per user, choices merged, newest first', () => {
      const frame = rebuilt()
      delete frame.data.currentPush.respondents
      frame.data.currentPush.type = 'MULTI'
      frame.data.currentPush.responders = [{ userId: 'ignored', name: 'Ignored', answeredOn: 1 }]
      frame.data.currentPush.responderGroups = [
        { optionId: 'o1', label: 'A', text: 'A', correct: true, count: 2, respondents: [
          { userId: 'u1', name: 'Anita', answeredOn: 10, choice: ['o1', 'o2'], isCorrect: true },
          { userId: 'u3', name: 'Priya', answeredOn: 30, isCorrect: false },
        ] },
        { optionId: 'o2', label: 'B', text: 'B', correct: true, count: 2, respondents: [
          { userId: 'u1', name: 'Anita', answeredOn: 10, choice: ['o1', 'o2'], isCorrect: true },
          { userId: 'u2', name: 'Rahul', answeredOn: 20, choice: ['o2'], isCorrect: false },
        ] },
        { optionId: 'o3', label: 'C', text: 'C', correct: false, count: 1, respondents: [
          { userId: 'u3', name: 'Priya', answeredOn: 30, isCorrect: false },
        ] },
        { optionId: 'o4', label: 'D', text: 'D', correct: false, count: 0, respondents: [] },
      ]
      expect(reduce([frame]).respondents).toEqual([
        { userId: 'u3', name: 'Priya', connected: true, joinedAt: 30, choice: ['o1', 'o3'], isCorrect: false },
        { userId: 'u2', name: 'Rahul', connected: true, joinedAt: 20, choice: ['o2'], isCorrect: false },
        { userId: 'u1', name: 'Anita', connected: true, joinedAt: 10, choice: ['o1', 'o2'], isCorrect: true },
      ])
    })

    it('adds the group\'s option to a person\'s responderGroups choice that is empty or lacks it', () => {
      const frame = rebuilt()
      delete frame.data.currentPush.respondents
      frame.data.currentPush.type = 'MULTI'
      frame.data.currentPush.responderGroups = [
        { optionId: 'o1', respondents: [
          { userId: 'u1', name: 'Anita', answeredOn: 10, choice: [] },
          { userId: 'u2', name: 'Rahul', answeredOn: 20, choice: ['o2'] },
        ] },
        { optionId: 'o2', respondents: [{ userId: 'u2', name: 'Rahul', answeredOn: 20, choice: ['o2'] }] },
      ]
      expect(reduce([frame]).respondents.map(person => [person.userId, person.choice])).toEqual([
        ['u2', ['o2', 'o1']],
        ['u1', ['o1']],
      ])
    })

    it('restores the words of a word cloud from currentPush.responders', () => {
      const frame = rebuilt()
      delete frame.data.currentPush.respondents
      frame.data.currentPush.responders = [{ userId: 'u1', name: 'Anita', answeredOn: 10, words: ['agile'] }, { userId: 'u2', name: 'Rahul', answeredOn: 20 }]
      expect(reduce([frame]).respondents).toEqual([
        { userId: 'u2', name: 'Rahul', connected: true, joinedAt: 20 },
        { userId: 'u1', name: 'Anita', connected: true, joinedAt: 10, words: ['agile'] },
      ])
    })

    it('completes the question that was live before the drop when another (or none) is live now, in the same room', () => {
      const before = reduce([
        live, pushed('p1', 'Q1'),
        { event: 'LIVE_RESULTS', data: { pushId: 'p1', total: 2, counts: [2, 0] } },
      ])
      const state = liPlayReducer(before, rebuilt())
      expect(state.push!.pushId).toBe('p3')
      expect(state.pushes).toEqual([expect.objectContaining({ pushId: 'p1', questionIndex: 0, total: 2, results: { total: 2, counts: [2, 0] } })])

      const none = liPlayReducer(before, { event: 'SESSION_STATE', roomId: 'r1', data: { status: 'LIVE', currentPush: null } })
      expect(none.pushes.map(item => item.pushId)).toEqual(['p1'])

      // once only, also when the server already lists it
      const listed = liPlayReducer(before, rebuilt([{ pushId: 'p1', questionIndex: 0, total: 2 }]))
      expect(listed.pushes.map(item => item.pushId)).toEqual(['p1'])
      // the same push still live: not completed
      const same = liPlayReducer(before, { event: 'SESSION_STATE', roomId: 'r1', data: { status: 'LIVE', currentPush: { pushId: 'p1', questionId: 'Q1', answersOpen: true } } })
      expect(same.pushes).toEqual([])
      // another room: not carried over
      expect(liPlayReducer(before, { ...rebuilt(), roomId: 'r2' }).pushes).toEqual([])
    })

    it('rebuilds the live question: closed, results shown, not revealed despite the coordinator\'s answer key', () => {
      const state = reduce([rebuilt()])
      expect(state.push).toEqual(expect.objectContaining({ pushId: 'p3', questionIndex: 2, answersOpen: false }))
      expect(state.revealed).toBe(false)
      expect(state.resultsShown).toBe(true)
      expect(state.responded).toBe(2)
      expect(state.results).toEqual({ total: 2, counts: [1, 1] })
      expect(state.respondents).toEqual([{ userId: 'u1', name: 'Anita', connected: true, joinedAt: 10 }])
      expect(state.textAnswers.map(answer => answer.text)).toEqual(['second', 'first'])
    })

    it('takes the completed questions from pushes[] (B14), keeping what this client saw of them', () => {
      const before = reduce([live, pushed('p1', 'Q1'), { event: 'LIVE_RESULTS', data: { pushId: 'p1', total: 1, counts: [1] } }, pushed('p2', 'Q2')])
      const state = liPlayReducer(before, rebuilt([
        { pushId: 'p1', questionIndex: 0, closedAt: 1, total: 1 },
        { pushId: 'p2', questionId: 'Q2', closedAt: 2, total: 0 },
      ]))
      expect(state.pushes.map(item => [item.pushId, item.questionIndex])).toEqual([['p1', 0], ['p2', 1]])
      expect(state.pushes[0].results).toEqual({ total: 1, counts: [1] })
    })

    it('without pushes[] keeps this client\'s completed questions for the same room only', () => {
      const before = reduce([live, pushed('p1', 'Q1'), pushed('p2', 'Q2')])
      // p2 was live before the drop and p3 is live now: p2 is completed too
      expect(liPlayReducer(before, rebuilt()).pushes.map(item => item.pushId)).toEqual(['p1', 'p2'])
      expect(liPlayReducer(before, { ...rebuilt(), roomId: 'other' }).pushes).toEqual([])
    })

    describe('the results of a closed question whose results were not shown', () => {
      // the timer closed answers (ANSWERS_STOPPED carries no results), then the socket came back: currentPush has
      // answered but no results, since they were never shown
      const closed = (extra: any = {}): RtsFrame => ({
        event: 'SESSION_STATE', roomId: 'r1',
        data: {
          status: 'LIVE',
          currentPush: { pushId: 'p1', questionId: 'Q1', answersOpen: false, answered: 1, resultsShown: false },
          ...extra,
        },
      })
      const ran = () => reduce([
        live, pushed('p1', 'Q1'),
        { event: 'LIVE_STATS', data: { pushId: 'p1', connected: 1, answered: 1 } },
        { event: 'LIVE_RESULTS', data: { pushId: 'p1', total: 1, counts: { o1: 1, o2: 0 } } },
        { event: 'ANSWERS_STOPPED', data: { pushId: 'p1', reason: 'TIMER' } },
      ])

      it('keeps the last results on ANSWERS_STOPPED', () => {
        expect(ran().results).toEqual({ total: 1, counts: { o1: 1, o2: 0 } })
      })

      it('keeps them across a SESSION_STATE for the same push in the same room', () => {
        const state = liPlayReducer(ran(), closed())
        expect(state.responded).toBe(1)
        expect(state.results).toEqual({ total: 1, counts: { o1: 1, o2: 0 } })
        // another room, or another push: nothing to keep
        expect(liPlayReducer(ran(), { ...closed(), roomId: 'r2' }).results).toBeNull()
        const other = closed()
        other.data.currentPush.pushId = 'p9'
        expect(liPlayReducer(ran(), other).results).toBeNull()
      })

      it('takes them from the coordinator\'s questions[] (by lastPushId), also after a refresh', () => {
        const questions = [
          { questionId: 'Q0', status: 'CLOSED', lastPushId: 'p0', answeredCount: 3, results: { pushId: 'p0', total: 3, counts: { o1: 3 } } },
          { questionId: 'Q1', status: 'CLOSED', lastPushId: 'p1', answeredCount: 1, results: { pushId: 'p1', total: 1, counts: { o1: 1, o2: 0 } } },
        ]
        expect(reduce([closed({ questions })]).results).toEqual({ total: 1, counts: { o1: 1, o2: 0 } })
        // the server's list wins over what this client had
        const fresh = [{ ...questions[1], results: { pushId: 'p1', total: 2, counts: { o1: 1, o2: 1 } } }]
        expect(liPlayReducer(ran(), closed({ questions: fresh })).results).toEqual({ total: 2, counts: { o1: 1, o2: 1 } })
        // currentPush.results (shown) wins over the list
        const shown = closed({ questions })
        shown.data.currentPush.results = { pushId: 'p1', total: 5, counts: { o1: 5 } }
        expect(reduce([shown]).results).toEqual({ total: 5, counts: { o1: 5 } })
      })

      it('fills the results of a completed question from questions[] when this client has none', () => {
        const state = reduce([closed({
          pushes: [{ pushId: 'p0', questionId: 'Q0', total: 3 }],
          questions: [{ questionId: 'Q0', lastPushId: 'p0', results: { pushId: 'p0', total: 3, counts: { o1: 3 } } }],
        })])
        expect(state.pushes[0].results).toEqual({ total: 3, counts: { o1: 3 } })
      })
    })
  })
})

describe('RtsSessionStore: deck selectors', () => {
  it('fills in what the pushing socket sent, without overriding the server', () => {
    const store = new RtsSessionStore(null)
    store.apply(live)
    store.apply({ event: 'PUSH_QUESTION_RESULT', requestId: 'pc-1', status: 'OK', data: { pushId: 'p1', endsAt: 9 } })
    expect(store.pushIndex()).toBeNull()
    store.annotatePush('p1', { questionId: 'Q2', type: 'MULTI', endsAt: 1 })
    expect(store.push()).toEqual(expect.objectContaining({ questionId: 'Q2', questionIndex: 1, type: 'MULTI', endsAt: 9 }))
    expect(store.pushIndex()).toBe(1)
    store.annotatePush('other', { text: 'x' })
    expect(store.push()!.text).toBeUndefined()
  })

  it('overwrites the live push\'s timer, null for no limit, and only for that push', () => {
    const store = new RtsSessionStore(null)
    store.apply(live)
    store.apply(pushed('p1', 'Q1'))
    store.annotatePush('p1', { timerSec: 30 })
    store.setPushTimer('p1', 50)
    expect(store.push()!.timerSec).toBe(50)
    expect(store.push()!.endsAt).toBe(32000)
    store.setPushTimer('p1', null)
    expect(store.push()!.timerSec).toBeNull()
    expect(store.push()!.endsAt).toBeNull()
    store.setPushTimer('other', 10)
    expect(store.push()!.timerSec).toBeNull()
  })

  it('lists the completed indexes, and the last question once ended', () => {
    const store = new RtsSessionStore(null)
    store.apply(live)
    store.apply(pushed('p1', 'Q1'))
    store.apply(pushed('p2', 'Q3'))
    expect(store.completedIndexes()).toEqual([0])
    expect(store.answersOpen()).toBe(true)
    store.apply({ event: 'SESSION_ENDED', data: {} })
    expect(store.completedIndexes()).toEqual([0, 2])
    expect(store.answersOpen()).toBe(false)
  })

  it('places UUID question ids by the form\'s ids once bound, and knows none of them before', () => {
    const store = new RtsSessionStore(null)
    store.apply(live)
    store.apply(pushed('p1', 'uuid-a'))
    store.apply(pushed('p2', 'uuid-c'))
    expect(store.pushIndex()).toBeNull()
    expect(store.completedIndexes()).toEqual([])
    let formIds = ['uuid-a', 'uuid-b']
    store.bindQuestionIds(() => formIds)
    expect(store.pushIndex()).toBeNull()
    expect(store.completedIndexes()).toEqual([0])
    formIds = ['uuid-a', 'uuid-b', 'uuid-c']
    store.bindQuestionIds(() => formIds)
    expect(store.pushIndex()).toBe(2)
  })

  it('fills in a UUID push\'s index from the form when the pushing socket sent none', () => {
    const store = new RtsSessionStore(null)
    store.bindQuestionIds(() => ['uuid-a', 'uuid-b'])
    store.apply(live)
    store.apply({ event: 'PUSH_QUESTION_RESULT', requestId: 'pc-1', status: 'OK', data: { pushId: 'p1', endsAt: 9 } })
    store.annotatePush('p1', { questionId: 'uuid-b' })
    expect(store.push()).toEqual(expect.objectContaining({ questionId: 'uuid-b', questionIndex: 1 }))
    expect(store.pushIndex()).toBe(1)
  })
})
