import { Injector } from '@angular/core'
import { MatSnackBar } from '@angular/material/snack-bar'
import { BehaviorSubject, Observable, of, throwError } from 'rxjs'
import { map } from 'rxjs/operators'
import { LiLearnerHost } from '../models/li-learner.model'
import { LiContext, LiRunStatus } from '../models/li-play.model'
import { FakeRtsConnection } from './fake-rts-connection'
import { LiLearnerSession } from './li-learner-session'
import { liSocketConnectionFactory } from './rts-connection'
import { liJoinResultFrom } from './li-validate'

const CTX: LiContext = { programId: 'do_p', batchId: 'b1', sessionId: 's1', groupId: 'g1' }
const OTHER: LiContext = { ...CTX, groupId: 'g2' }

const SINGLE = {
  questionId: 'Q1',
  questionIndex: 0,
  question: { type: 'SINGLE', text: '<p>Pick one</p>', options: ['A', 'B', 'C'], correct: [1] },
}

/** flush resolved promises (request replies) */
const flush = () => new Promise(resolve => setTimeout(resolve, 0))

describe('LiLearnerSession', () => {
  let fake: FakeRtsConnection
  let status: BehaviorSubject<LiRunStatus>
  let host: LiLearnerHost
  let session: LiLearnerSession

  function make(options: { lookup?: boolean, fakeStatus?: LiRunStatus } = {}): LiLearnerSession {
    fake = new FakeRtsConnection({ role: 'PARTICIPANT', selfUserId: 'me', status: options.fakeStatus || 'WAITING' })
    status = new BehaviorSubject<LiRunStatus>(fake.status)
    host = {
      getRtsCode: () => of('CODE'),
      join: () => of({ pass: 'pass', role: 'PARTICIPANT' }),
    }
    if (options.lookup !== false) {
      host.getStatus = () => of(status.value)
    }
    session = new LiLearnerSession(host, { statusPollMs: 1000 }, () => fake)
    return session
  }

  /** the coordinator starts the run, as the status lookup and the socket both see it */
  function coordinatorStarts(): void {
    fake.drive('START_SESSION')
    status.next('LIVE')
  }

  afterEach(() => {
    if (session) {
      session.ngOnDestroy()
    }
    if (fake) {
      fake.destroy()
    }
    jest.useRealTimers()
  })

  describe('before Join (§5.3 rows 1–2)', () => {
    it('open(ctx), status WAITING → Not started', () => {
      make()
      expect(session.open(CTX, 'Quick poll')).toBe('opened')
      expect(session.screen()).toBe('not-started')
      expect(session.title()).toBe('Quick poll')
      expect(fake.passCount).toBe(0)
    })

    it('Not started → Started, not joined when the lookup says LIVE', () => {
      jest.useFakeTimers()
      make()
      session.open(CTX)
      coordinatorStarts()
      expect(session.screen()).toBe('not-started')
      jest.advanceTimersByTime(1000)
      expect(session.screen()).toBe('started')
    })

    it('an ENDED run shows Ended and stops asking', () => {
      jest.useFakeTimers()
      make()
      status.next('ENDED')
      const getStatus = jest.spyOn(host, 'getStatus' as any)
      session.open(CTX)
      expect(session.screen()).toBe('ended')
      jest.advanceTimersByTime(5000)
      expect(getStatus).toHaveBeenCalledTimes(1)
    })

    it('a lookup refused as not enrolled (403 RTS_NOT_ENROLLED) shows Not enrolled and stops asking', () => {
      jest.useFakeTimers()
      make()
      const refused = { status: 403, error: { params: { err: 'RTS_NOT_ENROLLED' }, responseCode: 'RTS_NOT_ENROLLED' } }
      host.getStatus = jest.fn(() => throwError(refused))
      session.open(CTX)
      expect(session.screen()).toBe('not-enrolled')
      jest.advanceTimersByTime(5000)
      expect(host.getStatus).toHaveBeenCalledTimes(1)
    })

    it('a lookup that fails for a passing reason keeps connecting and asks again', () => {
      jest.useFakeTimers()
      make()
      host.getStatus = jest.fn(() => throwError({ status: 502 }))
      session.open(CTX)
      expect(session.screen()).toBe('connecting')
      jest.advanceTimersByTime(1000)
      expect(host.getStatus).toHaveBeenCalledTimes(2)
    })

    it('without a status lookup (no B10), Join is offered', () => {
      make({ lookup: false })
      session.open(CTX)
      expect(session.screen()).toBe('started')
    })

    it('opening the same one again changes nothing', () => {
      make()
      session.open(CTX)
      expect(session.open({ ...CTX })).toBe('same')
    })
  })

  describe('joined (§5.3 rows 3–9)', () => {
    beforeEach(() => {
      make()
      session.open(CTX)
      coordinatorStarts()
    })

    it('Started → Join → Joined, waiting', () => {
      session.join()
      expect(fake.passCount).toBe(1)
      expect(session.joined()).toBe(true)
      expect(session.screen()).toBe('waiting')
    })

    it('QUESTION_PUSHED → Question open, with the question and no answer key', () => {
      session.join()
      fake.drive('PUSH_QUESTION', SINGLE)
      expect(session.screen()).toBe('question')
      expect(session.canAnswer()).toBe(true)
      const question = session.question()
      expect(question && question.options.map(option => option.text)).toEqual(['A', 'B', 'C'])
      expect(question && question.correctIds).toEqual([])
    })

    it('Question open → submit → Response recorded', async () => {
      session.join()
      fake.drive('PUSH_QUESTION', SINGLE)
      const sending = session.submit({ choice: ['1'] })
      expect(session.submission()).toEqual(expect.objectContaining({ status: 'SENDING' }))
      expect(session.canAnswer()).toBe(false)
      await expect(sending).resolves.toEqual(expect.objectContaining({ status: 'RECORDED', answer: { choice: ['1'] } }))
      expect(session.screen()).toBe('recorded')
      expect(fake.sent.filter(item => item.event === 'SUBMIT_ANSWER')).toHaveLength(1)
      // protocol §5.6: pushId and the option ids (plain-text options get their positions as ids)
      expect(fake.sent[0].data).toEqual({ pushId: 'push-1', choice: ['1'] })
    })

    it('does not send an invalid answer, or a second one', async () => {
      session.join()
      fake.drive('PUSH_QUESTION', SINGLE)
      await session.submit({ choice: [] })
      expect(fake.sent.some(item => item.event === 'SUBMIT_ANSWER')).toBe(false)
      await session.submit({ choice: ['0'] })
      await session.submit({ choice: ['2'] })
      expect(fake.sent.filter(item => item.event === 'SUBMIT_ANSWER')).toHaveLength(1)
    })

    it('Question open → ANSWERS_STOPPED → Time\'s up', () => {
      session.join()
      fake.drive('PUSH_QUESTION', SINGLE)
      fake.drive('STOP_ANSWERS')
      expect(session.screen()).toBe('times-up')
      expect(session.canAnswer()).toBe(false)
    })

    it('a submit that loses the race with ANSWERS_STOPPED → Time\'s up with the reason', async () => {
      jest.useFakeTimers()
      session.join()
      fake.drive('PUSH_QUESTION', SINGLE)
      // the answer is on its way when the coordinator stops answers
      ;(fake as any).options.latencyMs = 100
      const sending = session.submit({ choice: ['0'] })
      fake.drive('STOP_ANSWERS')
      jest.advanceTimersByTime(100)
      await sending
      expect(session.screen()).toBe('times-up')
      expect(session.submission()).toEqual(expect.objectContaining({ status: 'NOT_RECORDED', reason: 'ANSWERS_STOPPED' }))
    })

    it('graded: Response recorded → RESULTS_SHOWN → still Response recorded (results come with the reveal)', async () => {
      session.join()
      fake.drive('PUSH_QUESTION', SINGLE)
      await session.submit({ choice: ['1'] })
      fake.drive('SHOW_RESULTS')
      expect(session.screen()).toBe('recorded')
      // the counts arrive now (choice counts keyed by option id, §6.2) and show with the reveal
      expect(session.store.results()).toEqual(expect.objectContaining({ counts: { 0: 0, 1: 1, 2: 0 } }))
    })

    it('graded: Time\'s up → RESULTS_SHOWN → still Time\'s up', () => {
      session.join()
      fake.drive('PUSH_QUESTION', SINGLE)
      fake.drive('STOP_ANSWERS')
      fake.drive('SHOW_RESULTS')
      expect(session.screen()).toBe('times-up')
    })

    it('poll: Response recorded → RESULTS_SHOWN → still Response recorded; answers closed, the Reveal → Results shown',
      async () => {
        session.join()
        fake.drive('PUSH_QUESTION', { ...SINGLE, question: { ...SINGLE.question, correct: undefined } })
        await session.submit({ choice: ['1'] })
        fake.drive('SHOW_RESULTS')
        expect(session.screen()).toBe('recorded')
        fake.drive('STOP_ANSWERS')
        expect(session.screen()).toBe('recorded')
        // the coordinator's Reveal on a question without an answer key: the results shown again
        fake.drive('SHOW_RESULTS')
        expect(session.screen()).toBe('results')
      })

    it('Results shown → ANSWER_REVEALED → Revealed, with the correct option', async () => {
      session.join()
      fake.drive('PUSH_QUESTION', SINGLE)
      await session.submit({ choice: ['1'] })
      fake.drive('SHOW_RESULTS')
      fake.drive('REVEAL_ANSWER')
      expect(session.screen()).toBe('revealed')
      expect(session.store.correct()).toEqual(['1'])
    })

    it('Response recorded → ANSWER_REVEALED with results not shown → still Response recorded; SHOW_RESULTS → Revealed',
      async () => {
        session.join()
        fake.drive('PUSH_QUESTION', SINGLE)
        await session.submit({ choice: ['1'] })
        fake.drive('STOP_ANSWERS')
        fake.drive('REVEAL_ANSWER')
        expect(session.screen()).toBe('recorded')
        fake.drive('SHOW_RESULTS')
        expect(session.screen()).toBe('revealed')
      })

    it('a new push after results → Question open again, the old answer forgotten', async () => {
      session.join()
      fake.drive('PUSH_QUESTION', SINGLE)
      await session.submit({ choice: ['1'] })
      fake.drive('SHOW_RESULTS')
      fake.drive('PUSH_QUESTION', { ...SINGLE, questionId: 'Q2', questionIndex: 1 })
      expect(session.screen()).toBe('question')
      expect(session.canAnswer()).toBe(true)
    })

    it('COORDINATOR_AWAY / _BACK: the paused banner on and off; the form is off meanwhile', () => {
      session.join()
      fake.drive('PUSH_QUESTION', SINGLE)
      fake.coordinatorAway()
      expect(session.paused()).toBe(true)
      expect(session.screen()).toBe('question')
      expect(session.canAnswer()).toBe(false)
      fake.coordinatorBack()
      expect(session.paused()).toBe(false)
      expect(session.canAnswer()).toBe(true)
    })

    it('SESSION_ENDED, close 1000 → Ended', () => {
      session.join()
      fake.drive('PUSH_QUESTION', SINGLE)
      fake.drive('END_SESSION')
      expect(session.screen()).toBe('ended')
    })
  })

  describe('connection (§5.3 rows 10–12)', () => {
    beforeEach(() => {
      make({ fakeStatus: 'LIVE' })
      status.next('LIVE')
      session.open(CTX)
      session.join()
      fake.drive('PUSH_QUESTION', SINGLE)
    })

    it('a drop → Reconnecting → back on the previous screen from SESSION_STATE', () => {
      jest.useFakeTimers()
      // hold the reconnect, to see the screen in between
      ;(fake as any).options.latencyMs = 500
      fake.simulateClose(1006)
      expect(session.screen()).toBe('reconnecting')
      // the fake waits once to reconnect and once more to open
      jest.advanceTimersByTime(1000)
      expect(session.screen()).toBe('question')
      expect(fake.passCount).toBe(2)
    })

    it('Response recorded survives a reconnect (myAnswer)', async () => {
      await session.submit({ choice: ['0'] })
      fake.simulateClose(1006)
      expect(session.screen()).toBe('recorded')
    })

    it('retries used up → Connection lost → Rejoin → reconnects', () => {
      fake.simulateUnreachable()
      expect(session.screen()).toBe('lost')
      session.rejoin()
      expect(session.screen()).toBe('question')
    })

    it('close 4429 → Full, for good', () => {
      fake.simulateClose(4429)
      expect(session.screen()).toBe('full')
    })
  })

  describe('Leave (§5.3 last row, §3.5)', () => {
    beforeEach(() => {
      make({ fakeStatus: 'LIVE' })
      status.next('LIVE')
      session.open(CTX)
      session.join()
    })

    it('sends LEAVE and goes back to Started → Join', () => {
      session.leave()
      expect(fake.sent.map(item => item.event)).toContain('LEAVE')
      expect(session.joined()).toBe(false)
      expect(session.context()).toEqual(CTX)
      expect(session.screen()).toBe('started')
    })

    it('rejoining after an answer does not allow a second one', async () => {
      fake.drive('PUSH_QUESTION', SINGLE)
      await session.submit({ choice: ['0'] })
      session.leave()
      session.join()
      expect(session.screen()).toBe('recorded')
    })

    it('leave(true) (the PiP\'s ×) also closes the Live Interaction', () => {
      session.leave(true)
      expect(session.context()).toBeNull()
      expect(session.screen()).toBe('idle')
      expect(session.pipVisible()).toBe(false)
    })
  })

  describe('leaving the page', () => {
    it('warns only while the learner is in the live room', () => {
      make({ fakeStatus: 'LIVE' })
      session.open(CTX)
      expect(session.warnOnUnload()).toBe(false)
      session.join()
      expect(session.warnOnUnload()).toBe(true)
      fake.drive('PUSH_QUESTION', SINGLE)
      expect(session.warnOnUnload()).toBe(true)
      fake.drive('END_SESSION')
      expect(session.warnOnUnload()).toBe(false)
    })

    it('no warning once the connection is lost', () => {
      make({ fakeStatus: 'LIVE' })
      session.open(CTX)
      session.join()
      fake.simulateUnreachable()
      expect(session.warnOnUnload()).toBe(false)
    })

    it('leaveOnUnload sends LEAVE when joined, and nothing otherwise', () => {
      make({ fakeStatus: 'LIVE' })
      session.open(CTX)
      session.leaveOnUnload()
      expect(fake.sent).toEqual([])
      session.join()
      session.leaveOnUnload()
      expect(fake.sent.map(item => item.event)).toEqual(['LEAVE'])
      expect(session.joined()).toBe(false)
    })
  })

  describe('one Live Interaction at a time (§5.2)', () => {
    it('another one while joined is busy; switchTo leaves first', () => {
      make({ fakeStatus: 'LIVE' })
      session.open(CTX)
      session.join()
      expect(session.open(OTHER)).toBe('busy')
      expect(session.context()).toEqual(CTX)
      session.switchTo(OTHER, 'Other')
      expect(fake.sent.map(item => item.event)).toContain('LEAVE')
      expect(session.context()).toEqual(OTHER)
      expect(session.joined()).toBe(false)
    })

    it('another one while not joined just replaces it', () => {
      make()
      session.open(CTX)
      expect(session.open(OTHER)).toBe('opened')
      expect(session.context()).toEqual(OTHER)
    })
  })

  describe('join problems', () => {
    it('403 on join → not enrolled, no reconnect', () => {
      jest.useFakeTimers()
      const join = jest.fn(() => throwError({ status: 403 }))
      host = { getRtsCode: () => of('CODE'), join }
      session = new LiLearnerSession(host, null, liSocketConnectionFactory)
      session.open(CTX)
      session.join()
      expect(session.screen()).toBe('not-enrolled')
      jest.advanceTimersByTime(60000)
      expect(join).toHaveBeenCalledTimes(1)
      expect(session.pipView()).toBeNull()
    })

    it('409 RTS_SESSION_NOT_LIVE on join → back to Not started, still asking for the status; no reconnect', () => {
      jest.useFakeTimers()
      const join = jest.fn(() => throwError({ status: 409, error: { params: { err: 'RTS_SESSION_NOT_LIVE' } } }))
      host = { getStatus: () => of('WAITING' as LiRunStatus), getRtsCode: () => of('CODE'), join }
      session = new LiLearnerSession(host, { statusPollMs: 1000 }, liSocketConnectionFactory)
      session.open(CTX)
      session.join()
      expect(session.joined()).toBe(false)
      expect(session.screen()).toBe('not-started')
      jest.advanceTimersByTime(60000)
      expect(join).toHaveBeenCalledTimes(1)
    })

    it('409 RTS_SESSION_NOT_LIVE on join without a status lookup → back to Started with the not-live problem', () => {
      const join = jest.fn(() => throwError({ status: 409, error: { params: { err: 'RTS_SESSION_NOT_LIVE' } } }))
      host = { getRtsCode: () => of('CODE'), join }
      session = new LiLearnerSession(host, null, liSocketConnectionFactory)
      session.open(CTX)
      expect(session.screen()).toBe('started')
      session.join('054105')
      expect(session.joined()).toBe(false)
      expect(session.screen()).toBe('started')
      expect(session.codeProblem()).toBe('NOT_LIVE')
      // the next Join clears it
      join.mockImplementation(() => of({ pass: 'p', role: 'PARTICIPANT' }) as any)
      session.join('054105')
      expect(session.codeProblem()).toBeNull()
    })

    it('sends the learner\'s 6-digit code with every JOIN', () => {
      const join = jest.fn((_code: string, _options?: any) => throwError({ status: 409, error: { params: { err: 'RTS_SESSION_NOT_LIVE' } } }))
      host = { getRtsCode: () => of('CODE'), join }
      session = new LiLearnerSession(host, null, liSocketConnectionFactory)
      session.open(CTX)
      session.join(' 054105 ')
      expect(join).toHaveBeenCalledWith('CODE', expect.objectContaining({ role: 'PARTICIPANT', rtsCode: '054105' }))
    })

    it('sends no code when Join has none', () => {
      const join = jest.fn((_code: string, _options?: any) => throwError({ status: 409, error: { params: { err: 'RTS_SESSION_NOT_LIVE' } } }))
      host = { getRtsCode: () => of('CODE'), join }
      session = new LiLearnerSession(host, null, liSocketConnectionFactory)
      session.open(CTX)
      session.join()
      expect(join.mock.calls[0][1]).not.toHaveProperty('rtsCode')
    })

    it('400 RTS_INVALID_CODE on join → back to Started with the code problem; the next Join clears it', () => {
      const join = jest.fn(() => throwError({ status: 400, error: { params: { err: 'RTS_INVALID_CODE' } } }))
      host = { getStatus: () => of('LIVE' as LiRunStatus), getRtsCode: () => of('CODE'), join }
      session = new LiLearnerSession(host, { statusPollMs: 60000 }, liSocketConnectionFactory)
      session.open(CTX)
      session.join('111111')
      expect(session.joined()).toBe(false)
      expect(session.screen()).toBe('started')
      expect(session.codeProblem()).toBe('INVALID_CODE')
      join.mockImplementation(() => throwError({ status: 409, error: { params: { err: 'RTS_SESSION_NOT_LIVE' } } }))
      session.join('054105')
      expect(session.codeProblem()).toBeNull()
    })

    it('429 on join (too many wrong codes) → back to Started with the too-many problem', () => {
      const join = jest.fn(() => throwError({ status: 429, error: { params: { err: 'RTS_TOO_MANY_REQUESTS' } } }))
      host = { getStatus: () => of('LIVE' as LiRunStatus), getRtsCode: () => of('CODE'), join }
      session = new LiLearnerSession(host, { statusPollMs: 60000 }, liSocketConnectionFactory)
      session.open(CTX)
      session.join('111111')
      expect(session.screen()).toBe('started')
      expect(session.codeProblem()).toBe('TOO_MANY')
    })

    it('409 RTS_RUN_ENDED on join → Ended', () => {
      const join = jest.fn(() => throwError({ status: 409, error: { params: { err: 'RTS_RUN_ENDED' } } }))
      host = { getRtsCode: () => of('CODE'), join }
      session = new LiLearnerSession(host, null, liSocketConnectionFactory)
      session.open(CTX)
      session.join()
      expect(session.screen()).toBe('ended')
    })

    it('200 with liveStatus RTS_RUN_ENDED on join → Ended, the message in a snackbar, no socket', () => {
      const body = { id: 'api.rts.live-interaction.connect', params: { status: 'SUCCESSFUL', err: null, errmsg: null }, responseCode: 'OK', result: { liveStatus: 'RTS_RUN_ENDED', message: 'This live interaction ended on 22 Dec 2026' } }
      const join = jest.fn(() => of(body).pipe(map(liJoinResultFrom)))
      const factory = jest.fn(liSocketConnectionFactory)
      const snackBar = { open: jest.fn() }
      const injector = Injector.create({ providers: [{ provide: MatSnackBar, useValue: snackBar }] })
      host = { getRtsCode: () => of('CODE'), join }
      session = new LiLearnerSession(host, null, factory, injector)
      session.open(CTX)
      session.join()
      expect(session.screen()).toBe('ended')
      expect(snackBar.open).toHaveBeenCalledWith('This live interaction ended on 22 Dec 2026', undefined, { duration: 4000 })
      expect(join).toHaveBeenCalledTimes(1)
    })

    it('200 with liveStatus RTS_SESSION_NOT_LIVE on join (no status lookup) → the coordinator has not started', () => {
      const join = jest.fn(() => of({ result: { liveStatus: 'RTS_SESSION_NOT_LIVE' } }).pipe(map(liJoinResultFrom)))
      host = { getRtsCode: () => of('CODE'), join }
      session = new LiLearnerSession(host, null, liSocketConnectionFactory)
      session.open(CTX)
      session.join()
      expect(session.screen()).toBe('started')
      expect(session.codeProblem()).toBe('NOT_LIVE')
    })

    it('no join code → Connection lost; Rejoin asks again', () => {
      let fail = true
      fake = new FakeRtsConnection({ role: 'PARTICIPANT', status: 'LIVE' })
      host = {
        getRtsCode: (): Observable<string> => fail ? throwError(new Error('no code')) : of('CODE'),
        join: () => of({ pass: 'pass' }),
      }
      session = new LiLearnerSession(host, null, () => fake)
      session.open(CTX)
      session.join()
      expect(session.screen()).toBe('lost')
      fail = false
      session.rejoin()
      expect(session.screen()).toBe('waiting')
    })
  })

  describe('PiP', () => {
    it('without a status lookup, nothing shows before Join; it shows once joined', () => {
      make({ lookup: false, fakeStatus: 'LIVE' })
      session.open(CTX)
      session.setOnStage(false)
      expect(session.screen()).toBe('started')
      expect(session.pipView()).toBeNull()
      expect(session.pipVisible()).toBe(false)
      session.join()
      expect(session.pipVisible()).toBe(true)
    })

    it('shows while a Live Interaction is open and the stage is not on screen', () => {
      make()
      expect(session.pipVisible()).toBe(false)
      session.open(CTX)
      session.setOnStage(true)
      expect(session.pipVisible()).toBe(false)
      session.setOnStage(false)
      expect(session.pipVisible()).toBe(true)
      expect(session.pipView()).toBe('not-started')
    })

    it('follows the run: question, answered, time\'s up', async () => {
      make({ fakeStatus: 'LIVE' })
      session.open(CTX)
      session.join()
      fake.drive('PUSH_QUESTION', SINGLE)
      expect(session.pipView()).toBe('question')
      await session.submit({ choice: ['0'] })
      expect(session.pipView()).toBe('answered')
      fake.drive('PUSH_QUESTION', { ...SINGLE, questionId: 'Q2' })
      fake.drive('STOP_ANSWERS')
      expect(session.pipView()).toBe('times-up')
    })

    it('Expand asks the host to go back, with where the host said to return to', () => {
      make()
      const asked: any[] = []
      session.expand$.subscribe(request => asked.push(request))
      session.open(CTX, 'Poll', '/viewer/offline-session/s1?resource=g1')
      session.expand()
      // a later open of the same one without returnTo keeps it
      session.open(CTX)
      session.expand()
      expect(asked).toEqual([
        { context: CTX, returnTo: '/viewer/offline-session/s1?resource=g1' },
        { context: CTX, returnTo: '/viewer/offline-session/s1?resource=g1' },
      ])
    })

    it('Minimize shows the PiP on the player too; Expand and restore() bring the stage back', () => {
      make({ fakeStatus: 'LIVE' })
      session.open(CTX)
      session.join()
      session.setOnStage(true)
      expect(session.pipVisible()).toBe(false)
      session.minimize()
      expect(session.minimized()).toBe(true)
      expect(session.pipVisible()).toBe(true)
      session.expand()
      expect(session.minimized()).toBe(false)
      expect(session.pipVisible()).toBe(false)
      session.minimize()
      session.restore()
      expect(session.pipVisible()).toBe(false)
      session.minimize()
      session.leave(true)
      expect(session.minimized()).toBe(false)
    })

    it('dismiss() after the end closes it', () => {
      make({ fakeStatus: 'LIVE' })
      session.open(CTX)
      session.join()
      fake.drive('END_SESSION')
      expect(session.pipView()).toBe('ended')
      session.dismiss()
      expect(session.pipVisible()).toBe(false)
    })
  })
})
