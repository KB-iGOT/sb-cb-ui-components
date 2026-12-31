import { Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { OverlayContainer } from '@angular/cdk/overlay'
import { of, throwError, NEVER } from 'rxjs'
import { LiveInteractionPlayModule } from '../../live-interaction-play.module'
import { LiLearnerHost, LiProgramInfo, LiSessionDay } from '../../models/li-learner.model'
import { LiContext, LiRunStatus } from '../../models/li-play.model'
import { FakeRtsConnection } from '../../services/fake-rts-connection'
import { LiLearnerSession } from '../../services/li-learner-session'
import { LiTelemetry } from '../../services/li-telemetry'
import { RtsRequestError, liSocketConnectionFactory } from '../../services/rts-connection'
import { LiPlayFeatures } from '../../tokens/li-play.tokens'
import { LiParticipantComponent } from './li-participant.component'

const CTX: LiContext = { programId: 'do_p', batchId: 'b1', sessionId: 's1', groupId: 'g1' }
const OTHER: LiContext = { ...CTX, groupId: 'g2' }

const SINGLE = {
  questionId: 'Q2',
  questionIndex: 1,
  timerSec: 30,
  question: { type: 'SINGLE', text: '<p>Pick one</p>', options: ['Red', 'Green', 'Blue'], correct: [1] },
}

@Component({
  template: `<sb-uic-li-participant *ngIf="shown" [context]="context" title="Quick poll" [program]="program"
    [sessionDay]="day"
    (backToProgram)="went.push('program')" (backToHome)="went.push('home')"></sb-uic-li-participant>`,
  standalone: false,
})
class HostComponent {
  shown = true
  context: LiContext = CTX
  program: LiProgramInfo | null = null
  day: LiSessionDay | null = null
  went: string[] = []
}

const flush = () => new Promise(resolve => setTimeout(resolve, 0))

describe('LiParticipantComponent', () => {
  let fixture: ComponentFixture<HostComponent>
  let element: HTMLElement
  let fake: FakeRtsConnection
  let session: LiLearnerSession
  let status: LiRunStatus
  let overlay: HTMLElement

  function setUp(options: { fakeStatus?: LiRunStatus, host?: LiLearnerHost, real?: boolean, config?: object,
    day?: LiSessionDay, features?: LiPlayFeatures } = {}): void {
    fake = new FakeRtsConnection({ role: 'PARTICIPANT', selfUserId: 'me', status: options.fakeStatus || 'WAITING',
      ...(options.features ? { features: options.features } : {}) })
    status = fake.status
    const host: LiLearnerHost = options.host || {
      getStatus: () => of(status),
      getRtsCode: () => of('CODE'),
      join: () => of({ pass: 'pass', role: 'PARTICIPANT' }),
    }
    session = new LiLearnerSession(host, { statusPollMs: 60000, ...(options.config || {}) },
      options.real ? liSocketConnectionFactory : () => fake)
    TestBed.configureTestingModule({
      imports: [LiveInteractionPlayModule, NoopAnimationsModule],
      declarations: [HostComponent],
      providers: [{ provide: LiLearnerSession, useValue: session }],
    })
    fixture = TestBed.createComponent(HostComponent)
    if (options.day) {
      fixture.componentInstance.day = options.day
    }
    element = fixture.nativeElement
    overlay = TestBed.inject(OverlayContainer).getContainerElement()
    fixture.detectChanges()
  }

  afterEach(() => {
    session.ngOnDestroy()
    fake.destroy()
    jest.useRealTimers()
  })

  const render = () => fixture.detectChanges()
  const screen = () => {
    render()
    const section = element.querySelector('[data-screen]')
    return section ? section.getAttribute('data-screen') : null
  }
  const one = (selector: string) => element.querySelector(selector) as HTMLElement
  const text = (selector: string) => (one(selector).textContent || '').replace(/\s+/g, ' ').trim()
  const button = (label: string) => (Array.from(element.querySelectorAll('button')) as HTMLButtonElement[])
    .find(item => (item.textContent || '').includes(label)) as HTMLButtonElement
  const telemetry = () => fixture.debugElement.children[0].injector.get(LiTelemetry)

  /** coordinator starts; the learner joins from the stage */
  function startAndJoin(): void {
    fake.drive('START_SESSION')
    status = 'LIVE'
    session.leave()
    render()
    joinWithCode()
    render()
  }

  /** types the code into the Started screen's field (as the learner would) */
  function enterCode(value: string): void {
    const input = one('.li-part-code') as HTMLInputElement
    input.value = value
    input.dispatchEvent(new Event('input'))
    render()
  }

  function joinWithCode(code = '054105'): void {
    enterCode(code)
    button('Join live interaction').click()
  }

  it('opens its Live Interaction on the session and hides the PiP while on screen', () => {
    setUp()
    expect(session.context()).toEqual(CTX)
    expect(session.title()).toBe('Quick poll')
    expect(session.onStage()).toBe(true)
    expect(session.pipVisible()).toBe(false)
  })

  it('leaving the player keeps the run in the PiP', () => {
    setUp()
    fixture.componentInstance.shown = false
    render()
    expect(session.onStage()).toBe(false)
    expect(session.pipVisible()).toBe(true)
  })

  describe('screens (§3.3)', () => {
    it('Not started: hourglass, the grey pill, no Join', () => {
      setUp()
      expect(screen()).toBe('not-started')
      expect(text('.li-part-title')).toBe('This live interaction hasn\'t started yet')
      expect(text('.li-part-pill')).toBe('Waiting for coordinator to begin')
      expect(text('.li-part-chip')).toBe('NOT STARTED')
      expect(button('Join')).toBeUndefined()
      expect(button('Leave session')).toBeUndefined()
      expect(one('.li-part-program')).toBeNull()
    })

    it('Joined, coordinator not started: "Waiting for the session to start", the program card, How it works', () => {
      setUp()
      fixture.componentInstance.program = { category: 'Blended Program', title: 'Holistic Living', facilitator: 'Dr. Anjali Mehta' }
      render()
      session.join('054105')
      expect(screen()).toBe('not-started')
      expect(text('.li-part-title')).toBe('Waiting for the session to start')
      expect(text('.li-part-pill')).toBe('Waiting for coordinator…')
      expect(text('.li-part-program-chip')).toBe('Blended Program')
      expect(text('.li-part-program-title')).toBe('Holistic Living')
      expect(text('.li-part-avatar')).toBe('AM')
      expect(text('.li-part-program-by-name')).toBe('Dr. Anjali Mehta')
      expect(element.querySelectorAll('.li-part-how-steps li')).toHaveLength(3)
      expect(button('Leave session')).toBeTruthy()
    })

    it('Joined, no program title: no card', () => {
      setUp()
      session.join('054105')
      expect(screen()).toBe('not-started')
      expect(one('.li-part-program')).toBeNull()
      expect(one('.li-part-how')).toBeTruthy()
    })

    it('Started, not joined: the green pill and Join; Join → Waiting', () => {
      setUp({ fakeStatus: 'LIVE' })
      status = 'LIVE'
      session.leave()
      expect(screen()).toBe('started')
      expect(text('.li-part-pill')).toBe('Live now · you can join')
      const interact = jest.spyOn(telemetry(), 'interact')
      joinWithCode()
      expect(screen()).toBe('waiting')
      expect(interact).toHaveBeenCalledWith('learner', 'li-learner-join')
      expect(text('.li-part-title')).toBe('Waiting for the first question')
      expect(one('.li-part-dots')).toBeTruthy()
      expect(button('Leave session')).toBeTruthy()
    })

    describe('no status lookup and no join code (the learner portal)', () => {
      it('offers Join without claiming the coordinator has started; Join connects with no rtsCode', () => {
        // validate is held open: only what Join sends matters here
        const join = jest.fn(() => NEVER)
        setUp({ real: true, host: { getRtsCode: () => of('CODE'), join }, config: { learnerJoinCode: false } })
        expect(screen()).toBe('started')
        expect(text('.li-part-title')).toBe('Join the live interaction')
        expect(element.querySelector('.li-part-pill')).toBeNull()
        expect(element.querySelector('.li-part-code')).toBeNull()
        expect(element.querySelector('.li-part-chip')).toBeNull()
        const joinButton = button('Join live interaction')
        expect(joinButton.disabled).toBe(false)
        joinButton.click()
        expect(join).toHaveBeenCalledTimes(1)
        const options: any = (join.mock.calls[0] as any[])[1]
        expect(options && options.rtsCode).toBeUndefined()
        expect(screen()).toBe('connecting')
      })

      it('a run that is not live yet: the coordinator has not started it; Check again connects again', () => {
        const join = jest.fn(() => throwError({ status: 409, error: { params: { err: 'RTS_SESSION_NOT_LIVE' } } }))
        setUp({ real: true, host: { getRtsCode: () => of('CODE'), join }, config: { learnerJoinCode: false } })
        button('Join live interaction').click()
        expect(screen()).toBe('coordinator-not-started')
        expect(text('.li-part-title')).toBe('Program coordinator has not started')
        expect(button('Join live interaction')).toBeUndefined()
        button('Check again').click()
        expect(join).toHaveBeenCalledTimes(2)
        expect(screen()).toBe('coordinator-not-started')
      })

      describe('on the session day: connects on load', () => {
        const portal = (join: jest.Mock, day: LiSessionDay | null = 'today') =>
          setUp({ real: true, host: { getRtsCode: () => of('CODE'), join }, config: { learnerJoinCode: false },
            day: day || undefined })

        it('a live run: in, with no Join click, once', () => {
          const join = jest.fn(() => NEVER)
          portal(join)
          expect(join).toHaveBeenCalledTimes(1)
          expect(screen()).toBe('connecting')
          render()
          expect(join).toHaveBeenCalledTimes(1)
        })

        it('not on the session day, or no day given: waits for Join', () => {
          for (const day of ['upcoming', 'past', null] as (LiSessionDay | null)[]) {
            const join = jest.fn(() => NEVER)
            portal(join, day)
            expect(join).not.toHaveBeenCalled()
            session.ngOnDestroy()
            TestBed.resetTestingModule()
          }
        })

        it('not started yet: says the coordinator has not started, without connecting again by itself', () => {
          const join = jest.fn(() => throwError({ status: 409, error: { params: { err: 'RTS_SESSION_NOT_LIVE' } } }))
          portal(join)
          expect(screen()).toBe('coordinator-not-started')
          render()
          expect(join).toHaveBeenCalledTimes(1)
          button('Check again').click()
          expect(join).toHaveBeenCalledTimes(2)
        })

        it('an ended run: the session is completed', () => {
          const join = jest.fn(() => throwError({ status: 409, error: { params: { err: 'RTS_RUN_ENDED' } } }))
          portal(join)
          expect(join).toHaveBeenCalledTimes(1)
          expect(screen()).toBe('ended')
          expect(text('.li-part-title')).toBe('The session is completed')
          expect(text('.li-part-body')).toBe('This live interaction has ended.')
        })

        it('after Leave: stays out', () => {
          const join = jest.fn(() => NEVER)
          portal(join)
          session.leave()
          render()
          expect(join).toHaveBeenCalledTimes(1)
          expect(screen()).toBe('started')
        })
      })
    })

    it('Started: Join waits for the 6-digit code; only digits are kept', () => {
      setUp()
      fake.drive('START_SESSION')
      status = 'LIVE'
      session.leave()
      expect(screen()).toBe('started')
      expect(one('.li-part-code-label').textContent).toContain('6-digit code')
      expect(button('Join live interaction').disabled).toBe(true)
      enterCode('05a4 1')
      expect((one('.li-part-code') as HTMLInputElement).value).toBe('0541')
      expect(button('Join live interaction').disabled).toBe(true)
      const join = jest.spyOn(session, 'join')
      enterCode('054 105 9')
      expect((one('.li-part-code') as HTMLInputElement).value).toBe('054105')
      expect(button('Join live interaction').disabled).toBe(false)
      button('Join live interaction').click()
      expect(join).toHaveBeenCalledWith('054105')
    })

    it('Started: a wrong code shows under the field, and the learner can try again', () => {
      setUp({
        host: {
          getStatus: () => of('LIVE' as LiRunStatus),
          getRtsCode: () => of('CODE'),
          join: () => throwError({ status: 400, error: { params: { err: 'RTS_INVALID_CODE' } } }),
        },
        real: true,
      })
      expect(screen()).toBe('started')
      joinWithCode('111111')
      expect(screen()).toBe('started')
      expect(text('.li-part-problem')).toBe('That code isn\'t right. Check the code on the screen and try again.')
      expect(one('.li-part-code').getAttribute('aria-invalid')).toBe('true')
      expect(button('Join live interaction').disabled).toBe(false)
    })

    it('Question open: the card with its number, the countdown and the form; Submit → Response recorded', async () => {
      setUp()
      startAndJoin()
      fake.drive('PUSH_QUESTION', SINGLE)
      expect(screen()).toBe('question')
      expect(text('.li-part-q-meta')).toBe('Question 2 · Single choice')
      expect(text('.li-part-q-text')).toBe('Pick one')
      expect(text('.li-part-chip')).toBe('LIVE')
      expect(one('sb-uic-li-countdown')).toBeTruthy()
      expect(button('Submit response').disabled).toBe(true)
      const interact = jest.spyOn(telemetry(), 'interact')
      ;(element.querySelectorAll('input[type=radio]')[1] as HTMLInputElement).click()
      render()
      button('Submit').click()
      await flush()
      expect(screen()).toBe('recorded')
      expect(interact).toHaveBeenCalledWith('learner', 'li-learner-submit', { target: 'Q2' })
      expect(text('.li-part-title')).toBe('Response recorded')
      expect(text('.li-part-body')).toBe('Thanks! Look at the main screen to see how the room answered.')
      expect(text('.li-part-answer-label')).toBe('Your answer · Question 2')
      expect(text('.li-part-answer-text')).toBe('Green')
      // the push does not say how many questions there are: no promise of a next one
      expect(text('.li-part-pill')).toBe('Waiting for the coordinator…')
      expect(element.querySelectorAll('input')).toHaveLength(0)
    })

    it('Time\'s up when answers close unanswered: the note and "missed this one"', () => {
      setUp()
      startAndJoin()
      fake.drive('PUSH_QUESTION', SINGLE)
      fake.drive('STOP_ANSWERS')
      expect(screen()).toBe('times-up')
      expect(text('.li-part-title')).toBe('Time\'s up')
      expect(text('.li-part-body')).toBe('Responses for this question are closed. Watch the main screen for the results.')
      expect(text('.li-part-info')).toContain('Missed this one?')
      expect(text('.li-part-pill')).toBe('Waiting for the coordinator…')
    })

    it('with the form\'s size in the push: "of 3", then the next question, or that the last one is done', () => {
      setUp()
      startAndJoin()
      fake.drive('PUSH_QUESTION', { ...SINGLE, questionCount: 3 })
      render()
      expect(text('.li-part-q-meta')).toBe('Question 2 of 3 · Single choice')
      fake.drive('STOP_ANSWERS')
      render()
      expect(text('.li-part-pill')).toBe('Waiting for the next question…')
      fake.drive('PUSH_QUESTION', { ...SINGLE, questionId: 'Q3', questionIndex: 2, questionCount: 3 })
      fake.drive('STOP_ANSWERS')
      render()
      expect(screen()).toBe('times-up')
      expect(text('.li-part-pill')).toBe('That was the last question · the coordinator will wrap up shortly')
    })

    it('Leave session is the red button on every screen', () => {
      setUp()
      startAndJoin()
      fake.drive('PUSH_QUESTION', SINGLE)
      render()
      expect(one('button.li-part-leave')).toBeTruthy()
      expect(element.querySelector('button.li-part-link')).toBeNull()
    })

    it('A send that fails: the pick stays and the button says Retry submit', async () => {
      setUp()
      startAndJoin()
      fake.drive('PUSH_QUESTION', SINGLE)
      render()
      ;(element.querySelectorAll('input[type=radio]')[1] as HTMLInputElement).click()
      render()
      jest.spyOn(fake, 'request').mockReturnValueOnce(Promise.reject(new RtsRequestError('TIMEOUT')))
      button('Submit response').click()
      await flush()
      expect(screen()).toBe('question')
      expect(button('Retry submit').disabled).toBe(false)
      expect(one('.li-answer-option--on').textContent).toContain('Green')
      expect(text('.li-part-problem')).toBe('Your response didn\'t go through. Please try again.')
    })

    it('Reconnecting on an open question: the question stays, the button waits for the connection', () => {
      setUp()
      startAndJoin()
      fake.drive('PUSH_QUESTION', SINGLE)
      render()
      ;(element.querySelectorAll('input[type=radio]')[1] as HTMLInputElement).click()
      render()
      jest.useFakeTimers()
      ;(fake as any).options.latencyMs = 100
      fake.simulateClose(1006)
      expect(screen()).toBe('reconnecting')
      expect(text('.li-part-chip')).toBe('RECONNECTING')
      expect(one('.li-part-q-text')).toBeTruthy()
      expect(one('.li-answer-option--on').textContent).toContain('Green')
      expect(button('Waiting for connection…').disabled).toBe(true)
    })

    it('Results shown on a graded question: response recorded and "waiting for the reveal"; results and answer come with the reveal', async () => {
      setUp()
      startAndJoin()
      fake.drive('PUSH_QUESTION', SINGLE)
      await session.submit({ choice: ['1'] })
      render()
      expect(screen()).toBe('recorded')
      expect(one('[data-note="reveal-pending"]')).toBeNull()

      fake.drive('SHOW_RESULTS')
      render()
      expect(screen()).toBe('recorded')
      expect(text('[data-note="reveal-pending"]')).toBe('Waiting for the coordinator to reveal the answer…')
      expect(element.querySelectorAll('sb-uic-li-results').length).toBe(0)
      expect(element.querySelectorAll('.li-bar').length).toBe(0)
      expect(element.querySelectorAll('.li-answer-option--correct').length).toBe(0)

      fake.drive('REVEAL_ANSWER')
      render()
      expect(screen()).toBe('revealed')
      expect(one('[data-note="reveal-pending"]')).toBeNull()
      expect(element.querySelectorAll('sb-uic-li-results').length).toBe(1)
      expect(one('.li-part-answer').textContent).toContain('Green')
    })

    it('"waiting for the reveal" follows the coordinator\'s switch: gone when off, back when on, also after answers close', async () => {
      setUp({ features: { updateTimer: true, hideResults: true, respondents: true, questionProgress: true } })
      startAndJoin()
      fake.drive('PUSH_QUESTION', { ...SINGLE, question: { ...SINGLE.question, correct: undefined } })
      fake.drive('SHOW_RESULTS')
      await session.submit({ choice: ['1'] })
      render()
      expect(one('[data-note="reveal-pending"]')).toBeTruthy()
      fake.drive('HIDE_RESULTS')
      render()
      expect(screen()).toBe('recorded')
      expect(one('[data-note="reveal-pending"]')).toBeNull()
      fake.drive('STOP_ANSWERS')
      fake.drive('SHOW_RESULTS')
      render()
      expect(screen()).toBe('recorded')
      expect(one('[data-note="reveal-pending"]')).toBeTruthy()
      fake.drive('HIDE_RESULTS')
      render()
      expect(one('[data-note="reveal-pending"]')).toBeNull()
    })

    it('Results shown on a graded question nobody here answered: time\'s up and "waiting for the reveal"', () => {
      setUp()
      startAndJoin()
      fake.drive('PUSH_QUESTION', SINGLE)
      fake.drive('STOP_ANSWERS')
      fake.drive('SHOW_RESULTS')
      render()
      expect(screen()).toBe('times-up')
      expect(text('[data-note="reveal-pending"]')).toBe('Waiting for the coordinator to reveal the answer…')
      expect(element.querySelectorAll('sb-uic-li-results').length).toBe(0)
    })

    it('Results shown on a poll: waiting for the coordinator; the Reveal → my answer and the results without names',
      async () => {
      setUp()
      startAndJoin()
      fake.drive('PUSH_QUESTION', { ...SINGLE, question: { ...SINGLE.question, correct: undefined } })
      await session.submit({ choice: ['1'] })
      fake.drive('SHOW_RESULTS')
      expect(screen()).toBe('recorded')
      expect(one('[data-note="reveal-pending"]').textContent).toContain('reveal the results')
      expect(one('sb-uic-li-results')).toBeNull()
      fake.drive('STOP_ANSWERS')
      fake.drive('SHOW_RESULTS')
      expect(screen()).toBe('results')
      expect(one('[data-note="reveal-pending"]')).toBeNull()
      // no answer key: no correct answer box
      expect(one('[data-box="correct"]')).toBeNull()
      expect(one('sb-uic-li-results')).toBeTruthy()
      expect(one('.li-part-answer').textContent).toContain('Green')
      // one results view only: no second copy of the options above the bars
      expect(element.querySelectorAll('sb-uic-li-answer-input').length).toBe(0)
      expect(element.querySelectorAll('.li-answer-option').length).toBe(0)
      expect(element.querySelectorAll('sb-uic-li-results').length).toBe(1)
      })

    it('Results shown on an open-ended question: after the Reveal, everyone\'s answers, without names', async () => {
      setUp()
      startAndJoin()
      fake.drive('PUSH_QUESTION', { ...SINGLE, question: { type: 'TEXT', text: '<p>Say something</p>' } })
      await session.submit({ text: 'My idea' })
      fake.drive('STOP_ANSWERS')
      fake.drive('SHOW_RESULTS')
      // results shown carry no answers: they come with the Reveal (REVEAL_ANSWER)
      expect(screen()).toBe('recorded')
      expect(one('sb-uic-li-results')).toBeNull()
      fake.drive('REVEAL_ANSWER')
      expect(screen()).toBe('revealed')
      expect(one('[data-box="correct"]')).toBeNull()
      const items = session.store.textAnswers()
      expect(items.length).toBeGreaterThan(0)
      const results = one('sb-uic-li-results')
      expect(results).toBeTruthy()
      expect(results.querySelectorAll('.li-answer-text').length).toBe(items.length)
      expect(results.textContent).toContain('My idea')
      // the answers alone: no names, no "Anonymous"
      expect(results.querySelectorAll('.li-answer-name').length).toBe(0)
      items.filter(answer => answer.name).forEach(answer => expect(results.textContent).not.toContain(answer.name))
    })

    it('Revealed: my answer, and the correct option marked in the results', async () => {
      setUp()
      startAndJoin()
      fake.drive('PUSH_QUESTION', SINGLE)
      await session.submit({ choice: ['0'] })
      fake.drive('SHOW_RESULTS')
      fake.drive('REVEAL_ANSWER')
      expect(screen()).toBe('revealed')
      expect(element.querySelectorAll('.li-answer-option').length).toBe(0)
      expect(one('.li-part-answer').textContent).toContain('Red')
      // the correct answer, in its own box under mine
      expect(one('[data-box="correct"]').textContent).toContain('Correct answer')
      expect(one('[data-box="correct"]').textContent).toContain('Green')
      expect(one('[data-box="correct"]').textContent).not.toContain('Red')
      const bars = Array.from(element.querySelectorAll('.li-bar')) as HTMLElement[]
      expect(bars.length).toBe(3)
      expect(bars[1].querySelector('.li-bar-check')).toBeTruthy()
      expect(bars[0].querySelector('.li-bar-check')).toBeNull()
      expect(bars[0].classList).toContain('li-bar--mine')
    })

    it('Coordinator away: the banner, and the form off', () => {
      setUp()
      startAndJoin()
      fake.drive('PUSH_QUESTION', SINGLE)
      fake.coordinatorAway()
      expect(screen()).toBe('question')
      expect(text('sb-uic-li-banner')).toContain('Connection to the coordinator was lost')
      expect((element.querySelector('input[type=radio]') as HTMLInputElement).disabled).toBe(true)
      fake.coordinatorBack()
      render()
      expect(one('sb-uic-li-banner')).toBeNull()
      expect((element.querySelector('input[type=radio]') as HTMLInputElement).disabled).toBe(false)
    })

    it('Ended: the thank-you screen', () => {
      setUp()
      startAndJoin()
      fake.drive('END_SESSION')
      expect(screen()).toBe('ended')
      expect(text('.li-part-title')).toBe('Session complete!')
      expect(one('.li-part-chip')).toBeNull()
      expect(button('Back to Program')).toBeUndefined()  // hidden for now
    })

    it('Reconnecting, then Connection lost with Rejoin', () => {
      setUp()
      startAndJoin()
      fake.simulateUnreachable()
      expect(screen()).toBe('lost')
      const interact = jest.spyOn(telemetry(), 'interact')
      expect(text('.li-part-chip')).toBe('OFFLINE')
      expect(text('.li-part-saved')).toBe('Answers you submitted before the connection dropped are saved.')
      button('Back to Home').click()
      expect(fixture.componentInstance.went).toEqual(['home'])
      button('Rejoin session').click()
      expect(screen()).toBe('waiting')
      expect(interact).toHaveBeenCalledWith('learner', 'li-learner-rejoin')
      jest.useFakeTimers()
      ;(fake as any).options.latencyMs = 100
      fake.simulateClose(1006)
      expect(screen()).toBe('reconnecting')
      expect(text('.li-part-title')).toBe('Trying to reconnect…')
      expect(text('.li-part-pill')).toBe('Reconnecting… attempt 1')
      expect(text('.li-part-saved')).toContain('are saved')
      expect(button('Leave session')).toBeTruthy()
    })

    it('Full: "This session is full"', () => {
      setUp()
      startAndJoin()
      fake.simulateClose(4429)
      expect(screen()).toBe('full')
      expect(text('.li-part-title')).toBe('This session is full')
    })

    it('Not enrolled: "You\'re not enrolled in this batch."', () => {
      setUp({
        real: true,
        host: { getStatus: () => of('LIVE'), getRtsCode: () => of('CODE'), join: () => throwError({ status: 403 }) },
      })
      joinWithCode()
      expect(screen()).toBe('not-enrolled')
      expect(text('.li-part-title')).toBe('You\'re not enrolled in this batch.')
    })
  })

  describe('Leave (§3.5)', () => {
    beforeEach(() => {
      setUp()
      startAndJoin()
    })

    const dialogButton = (label: string) => (Array.from(overlay.querySelectorAll('button')) as HTMLButtonElement[])
      .find(item => (item.textContent || '').includes(label)) as HTMLButtonElement

    it('asks first; Leave session sends LEAVE and the stage offers Join again', async () => {
      const interact = jest.spyOn(telemetry(), 'interact')
      button('Leave session').click()
      render()
      expect(overlay.textContent).toContain('Leave the live session?')
      dialogButton('Leave session').click()
      await flush()
      expect(fake.sent.map(item => item.event)).toContain('LEAVE')
      expect(interact).toHaveBeenCalledWith('leave-dialog', 'li-learner-leave')
      expect(screen()).toBe('started')
    })

    it('Stay in session keeps the learner in', async () => {
      const interact = jest.spyOn(telemetry(), 'interact')
      button('Leave session').click()
      render()
      dialogButton('Stay in session').click()
      await flush()
      expect(session.joined()).toBe(true)
      expect(interact).toHaveBeenCalledWith('leave-dialog', 'li-learner-stay')
    })
  })

  describe('one Live Interaction at a time', () => {
    it('joined to another: asks, then leaves it and opens this one', () => {
      setUp({ fakeStatus: 'LIVE' })
      status = 'LIVE'
      session.switchTo(OTHER)
      session.join()
      render()
      fixture.componentInstance.context = { ...CTX, groupId: 'g3' }
      render()
      expect(screen()).toBe('busy')
      expect(session.context()).toEqual(OTHER)
      // the other run stays in the PiP meanwhile
      expect(session.onStage()).toBe(false)
      button('Leave and open this one').click()
      expect(screen()).toBe('started')
      expect(session.context()).toEqual({ ...CTX, groupId: 'g3' })
      expect(fake.sent.map(item => item.event)).toContain('LEAVE')
      expect(session.onStage()).toBe(true)
    })
  })

  describe('offline session day (server date)', () => {
    it('today: opens and offers Join as usual', () => {
      setUp({ day: 'today' })
      expect(session.context()).toEqual(CTX)
      expect(['over', 'upcoming']).not.toContain(screen())
    })

    it('upcoming: says it opens on the session day, no Join, and the Live Interaction is not opened', () => {
      setUp({ day: 'upcoming' })
      expect(screen()).toBe('upcoming')
      expect(text('.li-part-title')).toBe('Live interaction not open yet')
      expect(text('.li-part-pill')).toBe('Opens on the session day')
      expect(button('Join live interaction')).toBeUndefined()
      expect(element.querySelector('.li-part-code')).toBeNull()
      expect(session.context()).toBeNull()
      expect(fake.sent.length).toBe(0)
    })

    it('past: Session over, no Join, no Back to Program (hidden for now)', () => {
      setUp({ day: 'past' })
      expect(screen()).toBe('over')
      expect(text('.li-part-title')).toBe('Session over')
      expect(button('Join live interaction')).toBeUndefined()
      expect(session.context()).toBeNull()
      expect(button('Back to Program')).toBeUndefined()  // hidden for now
    })

    it('the day turning to today opens the Live Interaction', () => {
      setUp({ day: 'upcoming' })
      expect(session.context()).toBeNull()
      fixture.componentInstance.day = 'today'
      render()
      expect(session.context()).toEqual(CTX)
      expect(['over', 'upcoming']).not.toContain(screen())
    })

    it('a run already joined here carries on past midnight', () => {
      setUp({ fakeStatus: 'LIVE', day: 'today' })
      startAndJoin()
      expect(session.joined()).toBe(true)
      fixture.componentInstance.day = 'past'
      render()
      expect(screen()).not.toBe('over')
      expect(session.joined()).toBe(true)
    })
  })

  describe('the header', () => {
    const tool = (name: string) => one(`.li-part-${name}`) as HTMLElement

    it('shows the name, then the status, then Minimize as an icon with its text as a tooltip', () => {
      setUp()
      startAndJoin()
      const bar = one('.li-part-bar') as HTMLElement
      expect(Array.from(bar.children).map(el => el.classList[0])).toEqual(['li-part-name', 'li-part-chip', 'li-part-tools'])
      expect(text('.li-part-name')).toBe('Quick poll')
      expect(tool('minimize').getAttribute('aria-label')).toBe('Minimize')
      expect(tool('minimize').querySelector('.li-part-tip')!.textContent).toBe('Minimize')
    })

    it('puts Full screen after Minimize, also as an icon with a tooltip', () => {
      Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true })
      try {
        setUp()
        startAndJoin()
        expect(tool('minimize').nextElementSibling).toBe(tool('fullscreen'))
        expect(tool('fullscreen').getAttribute('aria-label')).toBe('Full screen')
        expect(tool('fullscreen').querySelector('.li-part-tip')!.textContent).toBe('Full screen')
      } finally {
        delete (document as any).fullscreenEnabled
      }
    })
  })

  describe('Minimize', () => {
    it('sends the run to the PiP and leaves a strip with Restore; Restore brings it back', () => {
      setUp()
      startAndJoin()
      fake.drive('PUSH_QUESTION', SINGLE)
      const interact = jest.spyOn(telemetry(), 'interact')
      button('Minimize').click()
      expect(screen()).toBe('minimized')
      expect(session.pipVisible()).toBe(true)
      expect(text('.li-part-mini-text')).toBe('The live interaction is currently minimized. Click \'Restore\' to return to the full-screen view and continue.')
      expect(interact).toHaveBeenCalledWith('learner', 'li-learner-minimize')
      button('Restore').click()
      expect(screen()).toBe('question')
      expect(session.pipVisible()).toBe(false)
      expect(interact).toHaveBeenCalledWith('learner', 'li-learner-restore')
    })

    it('is not offered when there is nothing to follow (not enrolled)', () => {
      setUp({
        real: true,
        host: { getStatus: () => of('LIVE'), getRtsCode: () => of('CODE'), join: () => throwError({ status: 403 }) },
      })
      expect(button('Minimize')).toBeTruthy()
      joinWithCode()
      render()
      expect(button('Minimize')).toBeUndefined()
    })

    it('is not offered once the run has ended', () => {
      setUp()
      startAndJoin()
      expect(button('Minimize')).toBeTruthy()
      fake.drive('END_SESSION')
      expect(screen()).toBe('ended')
      expect(button('Minimize')).toBeUndefined()
    })

    it('opening the stage again shows it in full', () => {
      setUp()
      session.minimize()
      fixture.componentInstance.shown = false
      render()
      fixture.componentInstance.shown = true
      render()
      expect(session.minimized()).toBe(false)
      expect(screen()).toBe('not-started')
    })
  })

  it('opens again if the run was closed elsewhere (the PiP\'s ×) while the stage shows it', () => {
    setUp({ fakeStatus: 'LIVE' })
    status = 'LIVE'
    session.leave(true)
    expect(screen()).toBe('started')
    expect(session.context()).toEqual(CTX)
  })
})
