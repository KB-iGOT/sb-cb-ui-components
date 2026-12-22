import { LiPlayState, RtsFrame } from '../models/li-play.model'
import { FakeRtsConnection } from './fake-rts-connection'
import { LiClock } from './li-clock'
import { LI_PLAY_INITIAL_STATE, RtsSessionStore, liPersonFrom, liPlayReducer } from './rts-session.store'

function reduce(frames: RtsFrame[], state: LiPlayState = LI_PLAY_INITIAL_STATE): LiPlayState {
  return frames.reduce((current, frame) => liPlayReducer(current, frame), state)
}

const waiting: RtsFrame = {
  event: 'SESSION_STATE', roomId: 'r1', ts: 1000,
  data: { role: 'COORDINATOR', status: 'WAITING', connected: 0, participants: [], currentPush: null },
}

describe('liPlayReducer', () => {
  it('opens the lobby from SESSION_STATE WAITING with nobody joined', () => {
    const state = reduce([waiting])
    expect(state.status).toBe('WAITING')
    expect(state.role).toBe('COORDINATOR')
    expect(state.roomId).toBe('r1')
    expect(state.connected).toBe(0)
    expect(state.participants).toEqual([])
  })

  it('goes LIVE on an OK START_SESSION_RESULT and on SESSION_STARTED', () => {
    expect(reduce([waiting, { event: 'START_SESSION_RESULT', requestId: 'pc-1', status: 'OK', data: { status: 'LIVE' } }]).status)
      .toBe('LIVE')
    expect(reduce([waiting, { event: 'START_SESSION_RESULT', requestId: 'pc-1', status: 'OK' }]).status).toBe('LIVE')
    expect(reduce([waiting, { event: 'SESSION_STARTED', data: {} }]).status).toBe('LIVE')
  })

  it('keeps the state on a failed START_SESSION_RESULT', () => {
    const failed: RtsFrame = { event: 'START_SESSION_RESULT', requestId: 'pc-1', status: 'ERROR', error: { code: 'FORBIDDEN' } }
    expect(reduce([waiting, failed]).status).toBe('WAITING')
  })

  it('adds a joiner at the top and takes the server count', () => {
    const state = reduce([
      waiting,
      { event: 'PARTICIPANT_JOINED', data: { userId: 'u1', name: 'Anita', connected: 1, joinedAt: 5000 } },
      { event: 'PARTICIPANT_JOINED', data: { userId: 'u2', name: 'Rahul', connected: 2 } },
    ])
    expect(state.connected).toBe(2)
    expect(state.participants.map(person => person.userId)).toEqual(['u2', 'u1'])
    expect(state.participants[1]).toEqual({ userId: 'u1', name: 'Anita', connected: true, joinedAt: 5000 })
  })

  it('keeps a leaver with connected false, and counts only who is connected', () => {
    const state = reduce([
      waiting,
      { event: 'PARTICIPANT_JOINED', data: { userId: 'u1', name: 'Anita', connected: 1 } },
      { event: 'PARTICIPANT_JOINED', data: { userId: 'u2', name: 'Rahul', connected: 2 } },
      { event: 'PARTICIPANT_LEFT', data: { userId: 'u1', connected: 1 } },
    ])
    expect(state.connected).toBe(1)
    expect(state.participants.map(person => [person.userId, person.connected])).toEqual([['u2', true], ['u1', false]])
  })

  it('counts from the rows when a frame has no count', () => {
    const state = reduce([
      waiting,
      { event: 'PARTICIPANT_JOINED', data: { userId: 'u1', name: 'Anita' } },
      { event: 'PARTICIPANT_JOINED', data: { userId: 'u2', name: 'Rahul' } },
      { event: 'PARTICIPANT_LEFT', data: { userId: 'u2' } },
    ])
    expect(state.connected).toBe(1)
  })

  it('moves someone who comes back to the top, connected again', () => {
    const state = reduce([
      waiting,
      { event: 'PARTICIPANT_JOINED', data: { userId: 'u1', name: 'Anita', connected: 1 } },
      { event: 'PARTICIPANT_JOINED', data: { userId: 'u2', name: 'Rahul', connected: 2 } },
      { event: 'PARTICIPANT_LEFT', data: { userId: 'u1', connected: 1 } },
      { event: 'PARTICIPANT_JOINED', data: { userId: 'u1', name: 'Anita', connected: 2 } },
    ])
    expect(state.participants.map(person => [person.userId, person.connected])).toEqual([['u1', true], ['u2', true]])
  })

  it('reads id when a leave has no userId, as a join does', () => {
    const state = reduce([
      waiting,
      { event: 'PARTICIPANT_JOINED', data: { id: 7, name: 'Seven', connected: 1 } },
      { event: 'PARTICIPANT_LEFT', data: { id: 7, connected: 0 } },
    ])
    expect(state.participants).toEqual([{ userId: '7', name: 'Seven', connected: false }])
    expect(state.connected).toBe(0)
  })

  it('ignores a leave for an unknown userId', () => {
    const before = reduce([waiting, { event: 'PARTICIPANT_JOINED', data: { userId: 'u1', name: 'Anita', connected: 1 } }])
    const after = liPlayReducer(before, { event: 'PARTICIPANT_LEFT', data: { userId: 'nobody', connected: 0 } })
    expect(after).toBe(before)
  })

  it('has no join time for a participant sent without one (B9 not live)', () => {
    const state = reduce([waiting, { event: 'PARTICIPANT_JOINED', data: { userId: 'u1', name: 'Anita', connected: 1 } }])
    expect(state.participants[0].joinedAt).toBeUndefined()
  })

  it('takes the server\'s pushedQuestionIds as completed, except the live one, and keeps what it saw itself', () => {
    const seen: LiPlayState = {
      ...LI_PLAY_INITIAL_STATE, roomId: 'r1',
      pushes: [{ pushId: 'P-1', questionId: 'Q1', questionIndex: 0, total: 4 }],
    }
    const state = reduce([{
      event: 'SESSION_STATE', roomId: 'r1', ts: 2000,
      data: {
        role: 'COORDINATOR', status: 'LIVE', pushedQuestionIds: ['Q1', 'Q2', 'Q3', 'Q4'],
        currentPush: { pushId: 'P-4', questionId: 'Q4', type: 'TEXT', text: 'Why?', answersOpen: false },
      },
    }], seen)
    expect(state.pushes.map(item => [item.pushId, item.questionIndex])).toEqual([['P-1', 0], ['qid:Q2', 1], ['qid:Q3', 2]])
    expect(state.pushes[0].total).toBe(4)
  })

  it('replaces everything on SESSION_STATE, so a reconnect rebuilds the list', () => {
    const before = reduce([
      waiting,
      { event: 'START_SESSION_RESULT', requestId: 'pc-1', status: 'OK' },
      { event: 'PARTICIPANT_JOINED', data: { userId: 'u1', name: 'Anita', connected: 1 } },
      { event: 'ERROR', data: { code: 'TRY_AGAIN', message: 'later' } },
    ])
    const after = liPlayReducer({ ...before, connection: 'open' }, {
      event: 'SESSION_STATE', roomId: 'r1',
      data: {
        status: 'LIVE', connected: 2,
        participants: [{ userId: 'u3', name: 'Priya' }, { userId: 'u2', name: 'Rahul', connected: false }],
      },
    })
    expect(after.connection).toBe('open')
    expect(after.role).toBe('COORDINATOR')
    expect(after.status).toBe('LIVE')
    expect(after.connected).toBe(2)
    expect(after.error).toBeNull()
    expect(after.participants.map(person => [person.userId, person.connected])).toEqual([['u3', true], ['u2', false]])
  })

  it('lists SESSION_STATE participants newest first when each has a join time', () => {
    const state = liPlayReducer(LI_PLAY_INITIAL_STATE, {
      event: 'SESSION_STATE',
      data: { status: 'LIVE', participants: [{ userId: 'a', name: 'A', joinedAt: 1 }, { userId: 'b', name: 'B', joinedAt: 3 }] },
    })
    expect(state.participants.map(person => person.userId)).toEqual(['b', 'a'])
    expect(state.connected).toBe(2)
  })

  it('takes the current push from SESSION_STATE', () => {
    const state = liPlayReducer(LI_PLAY_INITIAL_STATE, {
      event: 'SESSION_STATE',
      data: {
        status: 'LIVE',
        currentPush: { pushId: 'p1', type: 'SINGLE', text: 'Q', answersOpen: true, answered: 4, correct: ['o1'], results: { total: 4 } },
        myAnswer: { status: 'RECORDED' },
      },
    })
    expect(state.push && state.push.pushId).toBe('p1')
    expect(state.responded).toBe(4)
    expect(state.revealed).toBe(true)
    expect(state.correct).toEqual(['o1'])
    expect(state.results).toEqual({ total: 4 })
    expect(state.myAnswer).toEqual({ status: 'RECORDED' })
  })

  it('takes the open-ended answers with names from RESULTS_SHOWN, newest first', () => {
    const live = liPlayReducer(LI_PLAY_INITIAL_STATE, {
      event: 'SESSION_STATE',
      data: { role: 'PARTICIPANT', status: 'LIVE', currentPush: { pushId: 'p1', type: 'TEXT', text: 'Q', answersOpen: false } },
    })
    const shown = liPlayReducer(live, {
      event: 'RESULTS_SHOWN',
      data: { pushId: 'p1', results: { total: 2, items: [{ name: 'Anita', text: 'A' }, { name: 'Rahul', text: 'B' }] } },
    })
    expect(shown.textAnswers.map(answer => [answer.name, answer.text])).toEqual([['Rahul', 'B'], ['Anita', 'A']])
    // the old shape, without items, keeps what was there
    expect(liPlayReducer(shown, { event: 'RESULTS_SHOWN', data: { pushId: 'p1', results: { total: 2 } } }).textAnswers.length)
      .toBe(2)
  })

  it('takes connected from LIVE_STATS', () => {
    expect(reduce([waiting, { event: 'LIVE_STATS', data: { connected: 7, answered: 3 } }])).toEqual(
      expect.objectContaining({ connected: 7, responded: 3 }))
    expect(reduce([waiting, { event: 'LIVE_STATS', data: {} }]).connected).toBe(0)
  })

  it('pauses on COORDINATOR_AWAY and goes LIVE again on COORDINATOR_BACK', () => {
    const live = reduce([waiting, { event: 'SESSION_STARTED' }])
    const away = liPlayReducer(live, { event: 'COORDINATOR_AWAY', data: { waitSec: 300 } })
    expect(away.status).toBe('PAUSED')
    expect(liPlayReducer(away, { event: 'COORDINATOR_BACK' }).status).toBe('LIVE')
  })

  it('does not pause or resume a run that is not going', () => {
    const away = liPlayReducer(reduce([waiting]), { event: 'COORDINATOR_AWAY' })
    expect(away.status).toBe('WAITING')
    expect(liPlayReducer(away, { event: 'COORDINATOR_BACK' }).status).toBe('WAITING')
    const live = reduce([waiting, { event: 'SESSION_STARTED' }])
    expect(liPlayReducer(live, { event: 'COORDINATOR_BACK' })).toBe(live)
    const ended = reduce([waiting, { event: 'SESSION_STARTED' }, { event: 'SESSION_ENDED' }])
    expect(liPlayReducer(ended, { event: 'COORDINATOR_AWAY' }).status).toBe('ENDED')
  })

  it('ends on SESSION_ENDED and stays ended', () => {
    const ended = reduce([waiting, { event: 'SESSION_STARTED' }, { event: 'SESSION_ENDED', data: { reason: 'COORDINATOR_ENDED' } }])
    expect(ended.status).toBe('ENDED')
    expect(liPlayReducer(ended, { event: 'COORDINATOR_BACK' }).status).toBe('ENDED')
  })

  it('keeps the state and records the error on ERROR', () => {
    const before = reduce([waiting, { event: 'SESSION_STARTED' }])
    const after = liPlayReducer(before, { event: 'ERROR', error: { code: 'FORBIDDEN', message: 'Not allowed' } })
    expect(after.status).toBe('LIVE')
    expect(after.error).toEqual({ code: 'FORBIDDEN', message: 'Not allowed' })
  })

  it('leaves the state alone for events it does not handle', () => {
    const before = reduce([waiting])
    expect(liPlayReducer(before, { event: 'SOMETHING_NEW', data: {} })).toBe(before)
  })
})

describe('liPersonFrom', () => {
  it('needs a userId and keeps only the known fields', () => {
    expect(liPersonFrom({ name: 'x' })).toBeNull()
    expect(liPersonFrom({ id: 7, name: 'Seven', avatarUrl: 'a.png', designation: 'Officer', joinedAt: '' })).toEqual({
      userId: '7', name: 'Seven', avatarUrl: 'a.png', designation: 'Officer', connected: true,
    })
  })
})

describe('RtsSessionStore', () => {
  let clock: LiClock
  let store: RtsSessionStore
  let fake: FakeRtsConnection

  beforeEach(() => {
    clock = new LiClock()
    store = new RtsSessionStore(clock)
    fake = new FakeRtsConnection()
    store.attach(fake)
  })

  afterEach(() => store.ngOnDestroy())

  it('follows the connection and its frames', () => {
    expect(store.connection()).toBe('idle')
    fake.connect('ABC123')
    expect(store.connection()).toBe('open')
    expect(store.status()).toBe('WAITING')
    fake.addParticipant({ userId: 'u1', name: 'Anita' })
    expect(store.connected()).toBe(1)
    expect(store.participants().length).toBe(1)
  })

  it('sets the server clock offset from each frame', () => {
    fake.connect('ABC123')
    fake.emit({ event: 'LIVE_STATS', ts: Date.now() + 60000, data: { connected: 0 } })
    expect(clock.offsetMs).toBeGreaterThan(59000)
  })

  it('is running only while LIVE or PAUSED', () => {
    fake.connect('ABC123')
    expect(store.isRunning()).toBe(false)
    fake.emit({ event: 'SESSION_STARTED' })
    expect(store.isRunning()).toBe(true)
    fake.emit({ event: 'COORDINATOR_AWAY' })
    expect(store.isRunning()).toBe(true)
    fake.emit({ event: 'SESSION_ENDED' })
    expect(store.isRunning()).toBe(false)
  })

  it('marks the service unreachable after the last failed reconnect, and clears it on the next connect', () => {
    fake.connect('ABC123')
    fake.simulateUnreachable()
    expect(store.connection()).toBe('closed')
    expect(store.connectionProblem()).toBe('UNREACHABLE')
    fake.retry()
    expect(store.connection()).toBe('open')
    expect(store.connectionProblem()).toBeNull()
  })

  it('marks a full session on close 4429', () => {
    fake.connect('ABC123')
    fake.simulateClose(4429)
    expect(store.connection()).toBe('closed')
    expect(store.connectionProblem()).toBe('FULL')
  })

  it('has no problem after a normal close 1000', () => {
    fake.connect('ABC123')
    fake.simulateClose(1000)
    expect(store.connection()).toBe('closed')
    expect(store.connectionProblem()).toBeNull()
  })

  it('reports ERROR events that are not a request reply', () => {
    const errors: string[] = []
    store.errors$.subscribe(error => errors.push(error.code))
    fake.connect('ABC123')
    fake.emit({ event: 'ERROR', data: { code: 'TRY_AGAIN' } })
    fake.emit({ event: 'ERROR', requestId: 'pc-9', data: { code: 'NOT_LIVE' } })
    expect(errors).toEqual(['TRY_AGAIN'])
    expect(store.error()).toEqual({ code: 'NOT_LIVE', message: '' })
  })

  it('goes back to the initial state on reset', () => {
    fake.connect('ABC123')
    fake.addParticipant({ userId: 'u1', name: 'Anita' })
    store.reset()
    expect(store.state()).toEqual(LI_PLAY_INITIAL_STATE)
  })

  it('stops following on detach', () => {
    fake.connect('ABC123')
    store.detach()
    fake.addParticipant({ userId: 'u1', name: 'Anita' })
    expect(store.participants()).toEqual([])
  })
})

describe('RtsSessionStore: reconnect attempts', () => {
  it('counts the attempts after a drop, and starts over once open or reset', () => {
    const store = new RtsSessionStore(null)
    expect(store.reconnectAttempt()).toBe(0)
    store.onClosed({ code: 1006, willRetry: true, gaveUp: false })
    store.onClosed({ code: 1006, willRetry: true, gaveUp: false })
    expect(store.reconnectAttempt()).toBe(2)
    store.onClosed({ code: 1006, willRetry: false, gaveUp: true })
    expect(store.reconnectAttempt()).toBe(2)
    store.setConnection('open')
    expect(store.reconnectAttempt()).toBe(0)
    store.onClosed({ code: 1006, willRetry: true, gaveUp: false })
    store.reset()
    expect(store.reconnectAttempt()).toBe(0)
  })
})

describe('RtsSessionStore: the run ended', () => {
  it('a close that says the run ended shows the end screen, with no connection problem', () => {
    const store = new RtsSessionStore(null)
    store.onClosed({ code: 1006, willRetry: true, gaveUp: false })
    store.onClosed({ code: 1000, willRetry: false, gaveUp: false, ended: true })
    expect(store.state().status).toBe('ENDED')
    expect(store.state().connectionProblem).toBeNull()
  })
})
