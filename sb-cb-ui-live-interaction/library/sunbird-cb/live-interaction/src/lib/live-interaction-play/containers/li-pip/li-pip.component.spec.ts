import { Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { OverlayContainer } from '@angular/cdk/overlay'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { of } from 'rxjs'
import { LiveInteractionPlayModule } from '../../live-interaction-play.module'
import { LiExpandRequest, LiLearnerHost } from '../../models/li-learner.model'
import { LiContext, LiRunStatus } from '../../models/li-play.model'
import { FakeRtsConnection } from '../../services/fake-rts-connection'
import { LiLearnerSession } from '../../services/li-learner-session'
import { LiTelemetry } from '../../services/li-telemetry'
import { LI_PIP_ENDED_MS, LI_PIP_POSITION_KEY, LiPipComponent, liReadPipPosition } from './li-pip.component'

const CTX: LiContext = { programId: 'do_p', batchId: 'b1', sessionId: 's1', groupId: 'g1' }
const RETURN_TO = '/viewer/offline-session/s1?batchId=b1&resource=g1'
const SINGLE = {
  questionId: 'Q3',
  questionIndex: 2,
  timerSec: 30,
  question: { type: 'SINGLE', text: 'Pick', options: ['A', 'B'] },
}

@Component({
  template: `<sb-uic-li-pip (expand)="expanded.push($event)"></sb-uic-li-pip>`,
  standalone: false,
})
class HostComponent {
  expanded: LiExpandRequest[] = []
}

const flush = () => new Promise(resolve => setTimeout(resolve, 0))

describe('LiPipComponent', () => {
  let fixture: ComponentFixture<HostComponent>
  let element: HTMLElement
  let fake: FakeRtsConnection
  let session: LiLearnerSession | null
  let status: LiRunStatus
  let overlay: HTMLElement

  function setUp(withSession = true): void {
    fake = new FakeRtsConnection({ role: 'PARTICIPANT', selfUserId: 'me', status: 'LIVE' })
    status = 'LIVE'
    const host: LiLearnerHost = {
      getStatus: () => of(status),
      getRtsCode: () => of('CODE'),
      join: () => of({ pass: 'pass', role: 'PARTICIPANT' }),
    }
    session = withSession ? new LiLearnerSession(host, { statusPollMs: 60000 }, () => fake) : null
    TestBed.configureTestingModule({
      imports: [LiveInteractionPlayModule, NoopAnimationsModule],
      declarations: [HostComponent],
      providers: withSession ? [{ provide: LiLearnerSession, useValue: session }] : [],
    })
    fixture = TestBed.createComponent(HostComponent)
    element = fixture.nativeElement
    overlay = TestBed.inject(OverlayContainer).getContainerElement()
    fixture.detectChanges()
  }

  beforeEach(() => sessionStorage.clear())

  afterEach(() => {
    if (session) {
      session.ngOnDestroy()
    }
    fake.destroy()
    jest.useRealTimers()
  })

  const render = () => fixture.detectChanges()
  const card = () => {
    render()
    return element.querySelector('.li-pip') as HTMLElement | null
  }
  const text = (selector: string) => ((element.querySelector(selector) || { textContent: '' }).textContent || '').replace(/\s+/g, ' ').trim()
  const telemetry = () => fixture.debugElement.children[0].injector.get(LiTelemetry)
  const button = (label: string) => element.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement
  const dialogButton = (label: string) => (Array.from(overlay.querySelectorAll('button')) as HTMLButtonElement[])
    .find(item => (item.textContent || '').includes(label)) as HTMLButtonElement

  /** the stage opened it and the learner moved away from the stage */
  function openedAndAway(join = false): LiLearnerSession {
    const live = session as LiLearnerSession
    live.open(CTX, 'Quick poll', RETURN_TO)
    if (join) {
      live.join()
    }
    live.setOnStage(false)
    return live
  }

  it('renders nothing when the app does not provide the learner session', () => {
    setUp(false)
    expect(card()).toBeNull()
  })

  it('shows while a Live Interaction is open and its stage is not on screen', () => {
    setUp()
    expect(card()).toBeNull()
    const live = openedAndAway()
    expect(card()).toBeTruthy()
    expect(text('.li-pip-title')).toBe('Quick poll')
    expect(text('.li-pip-pill')).toBe('LIVE')
    live.setOnStage(true)
    expect(card()).toBeNull()
  })

  it('follows the run: a question with its number, then the answer recorded', async () => {
    setUp()
    const live = openedAndAway(true)
    fake.drive('PUSH_QUESTION', SINGLE)
    card()
    expect(text('.li-pip-body-title')).toBe('Question 3 is open')
    expect(element.querySelector('.li-pip-bar')).toBeTruthy()
    await live.submit({ choice: ['0'] })
    card()
    expect(text('.li-pip-body-title')).toBe('Response recorded')
  })

  it('Expand: telemetry, and the host gets where to go back to', () => {
    setUp()
    openedAndAway(true)
    card()
    const interact = jest.spyOn(telemetry(), 'interact')
    button('Expand').click()
    expect(interact).toHaveBeenCalledWith('pip', 'li-pip-expand')
    expect(fixture.componentInstance.expanded).toEqual([{ context: CTX, returnTo: RETURN_TO }])
  })

  describe('× (§3.5)', () => {
    it('joined: asks; Leave session sends LEAVE and the PiP goes', async () => {
      setUp()
      openedAndAway(true)
      card()
      const interact = jest.spyOn(telemetry(), 'interact')
      button('Leave live session').click()
      render()
      expect(overlay.textContent).toContain('Leave the live session?')
      dialogButton('Leave session').click()
      await flush()
      expect(fake.sent.map(item => item.event)).toContain('LEAVE')
      expect(interact).toHaveBeenCalledWith('pip', 'li-pip-close')
      expect(interact).toHaveBeenCalledWith('leave-dialog', 'li-learner-leave')
      expect((session as LiLearnerSession).context()).toBeNull()
      expect(card()).toBeNull()
    })

    it('joined: Stay keeps the PiP', async () => {
      setUp()
      openedAndAway(true)
      card()
      button('Leave live session').click()
      render()
      dialogButton('Stay in session').click()
      await flush()
      expect((session as LiLearnerSession).joined()).toBe(true)
      expect(card()).toBeTruthy()
    })

    it('not joined: closes it without asking', () => {
      setUp()
      openedAndAway()
      card()
      button('Leave live session').click()
      render()
      expect(overlay.textContent).not.toContain('Leave the live session?')
      expect(card()).toBeNull()
    })
  })

  it('Rejoin after Connection lost', () => {
    setUp()
    openedAndAway(true)
    fake.simulateUnreachable()
    card()
    expect(text('.li-pip-pill')).toBe('OFFLINE')
    const interact = jest.spyOn(telemetry(), 'interact')
    ;(element.querySelector('.li-pip-rejoin') as HTMLButtonElement).click()
    expect(interact).toHaveBeenCalledWith('pip', 'li-pip-rejoin')
    card()
    expect(text('.li-pip-pill')).toBe('LIVE')
  })

  it('"Session ended" shows for 5 s, then the PiP goes', () => {
    jest.useFakeTimers()
    setUp()
    openedAndAway(true)
    fake.drive('END_SESSION')
    card()
    expect(text('.li-pip-body-title')).toBe('Session ended')
    jest.advanceTimersByTime(LI_PIP_ENDED_MS - 1)
    expect(card()).toBeTruthy()
    jest.advanceTimersByTime(1)
    expect(card()).toBeNull()
    expect((session as LiLearnerSession).context()).toBeNull()
  })

  it('minimized on the player: after "Session ended" the stage comes back in full instead', () => {
    jest.useFakeTimers()
    setUp()
    const live = session as LiLearnerSession
    live.open(CTX, 'Quick poll', RETURN_TO)
    live.join()
    live.setOnStage(true)
    live.minimize()
    fake.drive('END_SESSION')
    card()
    expect(text('.li-pip-body-title')).toBe('Session ended')
    jest.advanceTimersByTime(LI_PIP_ENDED_MS)
    expect(card()).toBeNull()
    expect(live.minimized()).toBe(false)
    expect(live.context()).toEqual(CTX)
  })

  it('keeps its position for the browser session', () => {
    setUp()
    openedAndAway()
    card()
    const pip = fixture.debugElement.children[0].componentInstance as LiPipComponent
    pip.onMoved({ x: 120, y: 80 })
    expect(JSON.parse(sessionStorage.getItem(LI_PIP_POSITION_KEY) as string)).toEqual({ x: 120, y: 80 })
    expect(liReadPipPosition(sessionStorage)).toEqual({ x: 120, y: 80 })
    render()
    expect((element.querySelector('.li-pip') as HTMLElement).style.left).toBe('120px')
  })

  it('ignores a bad stored position', () => {
    expect(liReadPipPosition({ getItem: () => '{bad json' })).toBeNull()
    expect(liReadPipPosition({ getItem: () => '{"x":"a","y":2}' })).toBeNull()
    expect(liReadPipPosition(null)).toBeNull()
  })
})
