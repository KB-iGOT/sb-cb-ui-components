import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatDialog } from '@angular/material/dialog'
import { MatSnackBar } from '@angular/material/snack-bar'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { ConfigurationsService, EventService } from '@sunbird-cb/utils-v2'
import { Subject, of } from 'rxjs'
import { LiveInteractionPlayModule } from '../../live-interaction-play.module'
import { LiContext } from '../../models/li-play.model'
import { LiQuestion } from '../../models/li-question.model'
import { FakeRtsConnection, FakeRtsOptions } from '../../services/fake-rts-connection'
import {
  LIVE_INTERACTION_PLAY_CONFIG,
  LI_PLAY_HOST,
  LI_RTS_CONNECTION_FACTORY,
  LiPlayConfigInput,
  LiPlayFeatures,
  LiPlayHost,
} from '../../tokens/li-play.tokens'
import { LiCoordinatorComponent } from './li-coordinator.component'

const context: LiContext = { programId: 'do_program', batchId: 'batch-1', sessionId: 'session-1', groupId: 'group-1' }

const QUESTIONS: LiQuestion[] = [
  {
    type: 'SINGLE', mode: 'GRADED', text: 'Which is first?',
    options: [{ id: 'o1', text: 'Alpha' }, { id: 'o2', text: 'Beta' }], correctOptionIds: ['o2'],
  },
  { type: 'SINGLE', mode: 'POLL', text: 'How do you feel?', options: [{ id: 'o1', text: 'Good' }, { id: 'o2', text: 'Meh' }] },
  { type: 'WORD_CLOUD', text: 'In a word?', maxChars: 30 },
  { type: 'TEXT', text: 'Anything else?', maxChars: 300 },
]

const ALL_FEATURES: LiPlayFeatures = { updateTimer: true, hideResults: true, respondents: true, questionProgress: true }

const OBJECT = { id: 'group-1', type: 'LiveInteraction', rollup: { l1: 'do_program', l2: 'batch-1', l3: 'session-1' } }

interface Raised {
  subType: string
  id: string
  target?: string
  pageid?: string
}

describe('LiCoordinatorComponent: interact telemetry', () => {
  let fixture: ComponentFixture<LiCoordinatorComponent>
  let component: LiCoordinatorComponent
  let element: HTMLElement
  let fake: FakeRtsConnection
  let events: { raiseInteractTelemetry: jest.Mock }
  let configurations: { userProfile: any }
  let dialogAnswer: boolean | 'extra' | undefined
  let dialog: { open: jest.Mock }

  interface SetupOptions {
    fake?: FakeRtsOptions
    config?: LiPlayConfigInput
    tab?: string
    eventService?: any
  }

  function setup(options: SetupOptions = {}): void {
    fake = new FakeRtsConnection({ status: 'LIVE', ...(options.fake || {}) })
    const host: LiPlayHost = {
      getQuestionGroup: jest.fn(() => of({ groupId: 'group-1', title: 'Design Understanding', questions: QUESTIONS })),
      getRtsCode: jest.fn(() => of('ABC123')),
      join: jest.fn(() => of({ pass: 'p', role: 'COORDINATOR' as const })),
      getQrImageUrl: jest.fn(() => of('qr.png')),
    }
    dialogAnswer = true
    TestBed.configureTestingModule({
      imports: [LiveInteractionPlayModule, NoopAnimationsModule],
      providers: [
        { provide: LI_PLAY_HOST, useValue: host },
        { provide: LI_RTS_CONNECTION_FACTORY, useValue: () => fake },
        { provide: EventService, useValue: options.eventService !== undefined ? options.eventService : events },
        { provide: ConfigurationsService, useValue: configurations },
        ...(options.config ? [{ provide: LIVE_INTERACTION_PLAY_CONFIG, useValue: options.config }] : []),
      ],
    })
    dialog = { open: jest.fn(() => ({ afterClosed: () => of(dialogAnswer) })) }
    TestBed.overrideProvider(MatDialog, { useValue: dialog })
    TestBed.overrideProvider(MatSnackBar, { useValue: { open: jest.fn() } })
    fixture = TestBed.createComponent(LiCoordinatorComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('context', context)
    if (options.tab) {
      fixture.componentRef.setInput('tab', options.tab)
    }
    fixture.detectChanges()
    // the PC has launched: the socket is open (Launch's validate is covered in li-coordinator.component.spec)
    fake.connect('ABC123')
    fixture.detectChanges()
    element = fixture.nativeElement
  }

  async function settle(): Promise<void> {
    for (let i = 0; i < 5; i += 1) {
      await Promise.resolve()
    }
    fixture.detectChanges()
  }

  async function click(selector: string): Promise<void> {
    (element.querySelector(selector) as HTMLButtonElement).click()
    await settle()
  }

  async function selectRow(index: number): Promise<void> {
    (element.querySelector(`.li-qrow[data-index="${index}"] .li-qrow-head`) as HTMLElement).click()
    await settle()
  }

  function sent(event: string): any[] {
    return fake.sent.filter(item => item.event === event).map(item => item.data)
  }

  /** the edata of every event so far, then forgets them */
  function raised(): Raised[] {
    const calls = events.raiseInteractTelemetry.mock.calls.map(call => call[0])
    events.raiseInteractTelemetry.mockClear()
    return calls.map(edata => {
      const { type, ...rest } = edata
      expect(type).toBe('click')
      return rest
    })
  }

  beforeEach(() => {
    events = { raiseInteractTelemetry: jest.fn() }
    configurations = { userProfile: null }
  })

  afterEach(() => {
    if (fixture) {
      fixture.destroy()
    }
  })

  it('raises nothing on load, nor when frames arrive', () => {
    setup({ fake: { status: 'WAITING' } })
    fake.emit({ event: 'PARTICIPANT_JOINED', data: { userId: 'u1', name: 'Anita' } })
    fixture.detectChanges()
    expect(raised()).toEqual([])
  })

  it('raises with the new object and rollup after a context change', async () => {
    setup()
    fixture.componentRef.setInput('context', { ...context, sessionId: 'session-2', groupId: 'group-2' })
    fixture.detectChanges()
    await click('.li-qr-stage-btn')
    expect(events.raiseInteractTelemetry).toHaveBeenCalledTimes(1)
    expect(events.raiseInteractTelemetry.mock.calls[0][1]).toEqual(
      { id: 'group-2', type: 'LiveInteraction', rollup: { l1: 'do_program', l2: 'batch-1', l3: 'session-2' } })
  })

  it('drops the old context when the context becomes null', () => {
    setup()
    fixture.componentRef.setInput('context', null)
    fixture.detectChanges()
    component.displayQrInStage()
    expect(events.raiseInteractTelemetry.mock.calls[0][1]).toEqual(
      { id: '', type: 'LiveInteraction', rollup: { l1: '', l2: '', l3: '' } })
  })

  describe('Lobby', () => {
    it('raises li-launch once Launch is confirmed, with the object, rollup and module', async () => {
      setup({ fake: { status: 'WAITING' } })
      await click('.li-qr-cta')
      expect(events.raiseInteractTelemetry).toHaveBeenCalledTimes(1)
      expect(events.raiseInteractTelemetry).toHaveBeenCalledWith(
        { type: 'click', subType: 'lobby', id: 'li-launch' }, OBJECT, { module: 'Live Interaction' })
      expect(sent('START_SESSION')).toEqual([{}])
    })

    it('raises nothing when Launch is cancelled', async () => {
      setup({ fake: { status: 'WAITING' } })
      dialogAnswer = false
      await click('.li-qr-cta')
      expect(raised()).toEqual([])
      expect(sent('START_SESSION')).toEqual([])
    })

    it('raises nothing when Launch is confirmed after it can no longer launch', async () => {
      setup({ fake: { status: 'WAITING' } })
      const closed = new Subject<boolean>()
      dialog.open.mockImplementation(() => ({ afterClosed: () => closed }))
      await click('.li-qr-cta')
      fake.emit({ event: 'SESSION_STARTED', data: {} })
      expect(component.canLaunch()).toBe(false)
      closed.next(true)
      closed.complete()
      await settle()
      expect(raised()).toEqual([])
      expect(sent('START_SESSION')).toEqual([])
    })

    it('raises li-display-qr-stage for Display QR in Stage View', async () => {
      setup()
      await click('.li-qr-stage-btn')
      expect(raised()).toEqual([{ subType: 'lobby', id: 'li-display-qr-stage' }])
    })

    it('raises li-tab-reports from View Report on an ended run', async () => {
      setup({ fake: { status: 'ENDED' } })
      await click('.li-qr-overlay--message .li-btn')
      expect(raised()).toEqual([{ subType: 'lobby', id: 'li-tab-reports' }])
    })
  })

  describe('Question Deck', () => {
    it('raises li-push-question, li-stop-answers and li-resume-answers with the question', async () => {
      setup({ tab: 'deck' })
      await selectRow(2)
      expect(raised()).toEqual([{ subType: 'question-deck', id: 'li-select-question', target: 'Q3' }])
      await click('.li-deck-primary')
      expect(sent('PUSH_QUESTION').length).toBe(1)
      expect(raised()).toEqual([{ subType: 'question-deck', id: 'li-push-question', target: 'Q3' }])
      await click('.li-deck-primary')
      expect(raised()).toEqual([{ subType: 'question-deck', id: 'li-stop-answers', target: 'Q3' }])
      await click('.li-deck-primary')
      expect(raised()).toEqual([{ subType: 'question-deck', id: 'li-resume-answers', target: 'Q3' }])
    })

    it('raises li-next and li-prev with the question moved to, and nothing past the ends', async () => {
      setup({ tab: 'deck' })
      await click('.li-deck-next')
      expect(raised()).toEqual([{ subType: 'question-deck', id: 'li-next', target: 'Q2' }])
      await click('.li-deck-prev')
      expect(raised()).toEqual([{ subType: 'question-deck', id: 'li-prev', target: 'Q1' }])
      component.prev()
      component.selectQuestion(QUESTIONS.length)
      expect(raised()).toEqual([])
    })

    it('raises nothing for re-selecting the current question', async () => {
      setup({ tab: 'deck' })
      await selectRow(0)
      await click('.li-deck-next')
      raised()
      await selectRow(1)
      expect(raised()).toEqual([])
    })

    it('raises nothing when the timer state or a clamped value does not change', () => {
      setup({ tab: 'deck' })
      // the timer starts off
      component.onTimerEnabled(false)
      expect(raised()).toEqual([])
      component.onTimerSeconds(10)
      expect(raised()).toEqual([{ subType: 'question-deck', id: 'li-timer-change', pageid: '10' }])
      // the stepper below the minimum clamps to the same value
      component.onTimerSeconds(0)
      expect(component.timerSec()).toBe(10)
      expect(raised()).toEqual([])
    })

    it('raises li-reveal-answer', async () => {
      setup({ tab: 'deck' })
      await click('.li-deck-primary')
      await click('.li-deck-primary')
      raised()
      await click('.li-deck-reveal')
      expect(raised()).toEqual([{ subType: 'question-deck', id: 'li-reveal-answer' }])
      expect(sent('REVEAL_ANSWER').length).toBe(1)
    })

    it('raises li-show-results, then li-hide-results with hideResults (B12)', async () => {
      setup({ tab: 'deck', fake: { features: ALL_FEATURES }, config: { features: ALL_FEATURES } })
      await click('.li-deck-primary')
      raised()
      await click('.li-deck-show-toggle')
      expect(raised()).toEqual([{ subType: 'question-deck', id: 'li-show-results' }])
      await click('.li-deck-show-toggle')
      expect(raised()).toEqual([{ subType: 'question-deck', id: 'li-hide-results' }])
    })

    it('raises nothing for a disabled Show live results', () => {
      setup({ tab: 'deck' })
      component.toggleResults()
      expect(raised()).toEqual([])
    })

    it('raises li-timer-off / li-timer-on, and li-timer-change with the new seconds in pageid', async () => {
      setup({ tab: 'deck' })
      await click('.li-deck-primary')
      raised()
      // the timer starts off
      await click('.li-switch[aria-label="Timer"]')
      expect(raised()).toEqual([{ subType: 'question-deck', id: 'li-timer-on' }])
      await click('.li-switch[aria-label="Timer"]')
      expect(raised()).toEqual([{ subType: 'question-deck', id: 'li-timer-off' }])
      await click('.li-switch[aria-label="Timer"]')
      expect(raised()).toEqual([{ subType: 'question-deck', id: 'li-timer-on' }])
      await click('.li-stepper-plus')
      expect(raised()).toEqual([{ subType: 'question-deck', id: 'li-timer-change', pageid: '130' }])
    })

    it('raises li-close-session once Close Session is confirmed', async () => {
      setup({ tab: 'deck' })
      await selectRow(QUESTIONS.length - 1)
      raised()
      await click('.li-deck-close')
      expect(raised()).toEqual([{ subType: 'question-deck', id: 'li-close-session' }])
      expect(sent('END_SESSION')).toEqual([{}])
    })

    it('raises nothing when the room changed while the Close Session confirmation was open', async () => {
      setup({ tab: 'deck' })
      await selectRow(QUESTIONS.length - 1)
      raised()
      const closed = new Subject<boolean>()
      dialog.open.mockImplementation(() => ({ afterClosed: () => closed }))
      await click('.li-deck-close')
      fixture.componentRef.setInput('context', { ...context, sessionId: 'session-2' })
      fixture.detectChanges()
      closed.next(true)
      closed.complete()
      await settle()
      expect(raised()).toEqual([])
      expect(sent('END_SESSION')).toEqual([])
    })

    it('raises nothing when Close Session is cancelled', async () => {
      setup({ tab: 'deck' })
      await selectRow(QUESTIONS.length - 1)
      raised()
      dialogAnswer = false
      await click('.li-deck-close')
      expect(raised()).toEqual([])
      expect(sent('END_SESSION')).toEqual([])
    })

    it('raises li-tab-lobby from the "yet to be launched" View Lobby link', async () => {
      setup({ tab: 'deck', fake: { status: 'WAITING' } })
      await click('.li-deck-link')
      expect(raised()).toEqual([{ subType: 'question-deck', id: 'li-tab-lobby' }])
    })

    it('raises nothing for replies and room events (another coordinator\'s push, answers)', async () => {
      setup({ tab: 'deck', fake: { participants: [{ userId: 'u1', name: 'Anita', connected: true }] } })
      await click('.li-deck-primary')
      raised()
      fake.submitAnswer('u1', { choice: [0] })
      fake.emit({ event: 'ANSWERS_STOPPED', data: { pushId: 'push-1' } })
      fixture.detectChanges()
      expect(raised()).toEqual([])
    })
  })

  describe('Leave dialog', () => {
    it('raises li-leave-stay for Stay (and for Escape), then li-leave for Leave', () => {
      setup()
      dialogAnswer = false
      component.confirmLeave().subscribe()
      expect(raised()).toEqual([{ subType: 'leave-dialog', id: 'li-leave-stay' }])
      dialogAnswer = undefined
      component.confirmLeave().subscribe()
      expect(raised()).toEqual([{ subType: 'leave-dialog', id: 'li-leave-stay' }])
      dialogAnswer = true
      component.confirmLeave().subscribe()
      expect(raised()).toEqual([{ subType: 'leave-dialog', id: 'li-leave' }])
      // agreed: no dialog, no event
      component.confirmLeave().subscribe()
      expect(raised()).toEqual([])
    })

    it('raises li-leave-end-all for End for everyone', async () => {
      setup()
      dialogAnswer = 'extra'
      await click('.li-header-back')
      expect(raised()).toEqual([{ subType: 'leave-dialog', id: 'li-leave-end-all' }])
      expect(sent('END_SESSION')).toEqual([{}])
    })

    it('raises nothing when no dialog is needed', () => {
      setup({ fake: { status: 'WAITING' } })
      component.confirmLeave().subscribe()
      expect(raised()).toEqual([])
    })
  })

  describe('Header', () => {
    it('raises li-view-stage from the Stage View switch, and nothing for the Coordinator side', async () => {
      setup()
      const options = Array.from(element.querySelectorAll('.li-view-option')) as HTMLButtonElement[]
      options[0].click()
      options[1].click()
      await settle()
      expect(raised()).toEqual([{ subType: 'header', id: 'li-view-stage' }])
    })

    it('raises li-tab-<tab> for each tab picked, and nothing for the open one', async () => {
      setup()
      const tabs = () => Array.from(element.querySelectorAll('.li-tab')) as HTMLButtonElement[]
      tabs()[0].click()
      tabs()[1].click()
      await settle()
      tabs()[2].click()
      await settle()
      tabs()[0].click()
      await settle()
      expect(raised()).toEqual([
        { subType: 'header', id: 'li-tab-deck' },
        { subType: 'header', id: 'li-tab-reports' },
        { subType: 'header', id: 'li-tab-lobby' },
      ])
    })
  })

  describe('telemetry never breaks a feature', () => {
    it('still launches and pushes when raiseInteractTelemetry throws', async () => {
      events.raiseInteractTelemetry.mockImplementation(() => {
        throw new Error('telemetry down')
      })
      setup({ fake: { status: 'WAITING' } })
      await click('.li-qr-cta')
      expect(sent('START_SESSION')).toEqual([{}])
      expect(component.store.status()).toBe('LIVE')
      component.selectTab('deck')
      await settle()
      await click('.li-deck-primary')
      expect(sent('PUSH_QUESTION').length).toBe(1)
    })

    it('still works without an EventService', async () => {
      setup({ tab: 'deck', eventService: null })
      await click('.li-deck-primary')
      expect(sent('PUSH_QUESTION').length).toBe(1)
    })
  })

  describe('currentUser', () => {
    it('is null without a profile, and telemetry is still raised', async () => {
      setup()
      expect(component.currentUser()).toBeNull()
      await click('.li-qr-stage-btn')
      expect(raised().length).toBe(1)
    })

    it('reads a profile loaded after the page was created', () => {
      setup()
      expect(component.currentUser()).toBeNull()
      configurations.userProfile = { userId: 'u-2', userName: 'rahul_v' }
      expect(component.currentUser()).toEqual({ userId: 'u-2', name: 'rahul_v' })
    })

    it('is the profile\'s user', () => {
      configurations.userProfile = { userId: 'u-1', firstName: 'Anita', lastName: 'Sharma', profileImage: 'a.png' }
      setup()
      expect(component.currentUser()).toEqual({ userId: 'u-1', name: 'Anita Sharma', avatarUrl: 'a.png' })
    })
  })
})
