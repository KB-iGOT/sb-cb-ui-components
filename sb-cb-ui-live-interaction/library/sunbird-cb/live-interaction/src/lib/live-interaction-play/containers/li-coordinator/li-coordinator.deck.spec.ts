import { OverlayContainer } from '@angular/cdk/overlay'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatDialog } from '@angular/material/dialog'
import { MatSnackBar } from '@angular/material/snack-bar'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { Subject, of } from 'rxjs'
import { ConfigurationsService, EventService } from '@sunbird-cb/utils-v2'
import { LiQuestion } from '../../models/li-question.model'
import { LiveInteractionPlayModule } from '../../live-interaction-play.module'
import { LiConfirmDialogComponent } from '../../ui/li-confirm-dialog/li-confirm-dialog.component'
import { LiRespondentsDialogComponent } from '../../ui/li-respondents-dialog/li-respondents-dialog.component'
import { LiContext } from '../../models/li-play.model'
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
    type: 'SINGLE', mode: 'GRADED', text: '<p>Which is <b>first</b>?</p>',
    options: [{ id: 'o1', text: 'Alpha' }, { id: 'o2', text: 'Beta' }, { id: 'o3', text: 'Gamma' }],
    correctOptionIds: ['o2'],
  },
  {
    type: 'MULTI', mode: 'GRADED', text: 'Pick all that apply',
    options: [{ id: 'o1', text: 'One' }, { id: 'o2', text: 'Two' }, { id: 'o3', text: 'Three' }],
    correctOptionIds: ['o1', 'o3'],
  },
  { type: 'SINGLE', mode: 'POLL', text: 'How do you feel?', options: [{ id: 'o1', text: 'Good' }, { id: 'o2', text: 'Meh' }] },
  { type: 'WORD_CLOUD', text: 'In a word?', maxChars: 30 },
  { type: 'TEXT', text: 'Anything else?', maxChars: 300 },
]

const ALL_FEATURES: LiPlayFeatures = { updateTimer: true, hideResults: true, respondents: true, questionProgress: true }
/** a host's own defaultSec still wins; the timer tests use 30 s and turn the timer on, as it starts off */
const TIMER_30: LiPlayConfigInput = { timer: { defaultSec: 30 } }

const PEOPLE = ['Anita Sharma', 'Rahul Verma', 'Priya Nair'].map((name, index) => ({ userId: `u${index + 1}`, name, connected: true }))

describe('LiCoordinatorComponent: Question Deck on FakeRtsConnection', () => {
  let fixture: ComponentFixture<LiCoordinatorComponent>
  let component: LiCoordinatorComponent
  let element: HTMLElement
  let fake: FakeRtsConnection
  let dialogAnswer: boolean
  let dialog: { open: jest.Mock }
  let snackBar: { open: jest.Mock }

  /** realDialog: keep the module's MatDialog, so the confirmation really renders in the overlay */
  function setup(options: FakeRtsOptions = {}, config: LiPlayConfigInput | null = null, realDialog = false, questions = QUESTIONS): void {
    fake = new FakeRtsConnection({ status: 'LIVE', participants: PEOPLE.map(person => ({ ...person })), ...options })
    const host: LiPlayHost = {
      getQuestionGroup: jest.fn(() => of({ groupId: 'group-1', title: 'Design Understanding', questions })),
      getRtsCode: jest.fn(() => of('ABC123')),
      join: jest.fn(() => of({ pass: 'p', role: 'COORDINATOR' as const })),
      getQrImageUrl: jest.fn(() => of('qr.png')),
    }
    dialogAnswer = true
    dialog = { open: jest.fn(() => ({ afterClosed: () => of(dialogAnswer), close: jest.fn() })) }
    snackBar = { open: jest.fn() }
    TestBed.configureTestingModule({
      imports: [LiveInteractionPlayModule, NoopAnimationsModule],
      providers: [
        { provide: LI_PLAY_HOST, useValue: host },
        { provide: LI_RTS_CONNECTION_FACTORY, useValue: () => fake },
        { provide: EventService, useValue: { raiseInteractTelemetry: jest.fn() } },
        { provide: ConfigurationsService, useValue: { userProfile: null } },
        ...(config ? [{ provide: LIVE_INTERACTION_PLAY_CONFIG, useValue: config }] : []),
      ],
    })
    if (!realDialog) {
      TestBed.overrideProvider(MatDialog, { useValue: dialog })
    }
    TestBed.overrideProvider(MatSnackBar, { useValue: snackBar })
    fixture = TestBed.createComponent(LiCoordinatorComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('context', context)
    fixture.componentRef.setInput('tab', 'deck')
    fixture.detectChanges()
    // the PC has launched: the socket is open (Launch's validate is covered in li-coordinator.component.spec)
    fake.connect('ABC123')
    fixture.detectChanges()
    element = fixture.nativeElement
  }

  function render(): void {
    fixture.detectChanges()
  }

  /** the fake replies at once; its promise callbacks need a few microtasks */
  async function settle(): Promise<void> {
    for (let i = 0; i < 5; i += 1) {
      await Promise.resolve()
    }
    render()
  }

  function text(selector: string, root: ParentNode = element): string {
    const found = root.querySelector(selector)
    return found ? (found.textContent || '').replace(/\s+/g, ' ').trim() : ''
  }

  function all(selector: string): HTMLElement[] {
    return Array.from(element.querySelectorAll(selector)) as HTMLElement[]
  }

  function button(selector: string): HTMLButtonElement {
    return element.querySelector(selector) as HTMLButtonElement
  }

  function primary(): HTMLButtonElement {
    return button('.li-deck-primary')
  }

  async function click(selector: string): Promise<void> {
    button(selector).click()
    await settle()
  }

  /** the timer starts off when the deck opens */
  async function turnTimerOn(): Promise<void> {
    expect(button('.li-switch[aria-label="Timer"]').getAttribute('aria-checked')).toBe('false')
    await click('.li-switch[aria-label="Timer"]')
  }

  function row(index: number): HTMLElement {
    return element.querySelector(`.li-qrow[data-index="${index}"]`) as HTMLElement
  }

  function chips(): string[] {
    return QUESTIONS.map((_question, index) => text('sb-uic-li-status-pill', row(index)))
  }

  function sent(event: string): any[] {
    return fake.sent.filter(item => item.event === event).map(item => item.data)
  }

  function barValues(): string[] {
    return all('.li-deck-card .li-bar-value').map(value => value.textContent!.replace(/\s+/g, ''))
  }

  async function selectRow(index: number): Promise<void> {
    (row(index).querySelector('.li-qrow-head') as HTMLElement).click()
    await settle()
  }

  afterEach(() => {
    if (fixture) {
      fixture.destroy()
    }
    jest.useRealTimers()
  })

  describe('before launch', () => {
    it('shows the "yet to be launched" banner whose View Lobby link switches tab, the questions, and no controls', async () => {
      setup({ status: 'WAITING' })
      expect(text('.li-deck-banner--waiting .li-banner-text')).toBe(
        'Live interaction is yet to be launched. You can view the questions here or go to "View Lobby" to launch the Live Interaction.')
      expect(element.querySelector('.li-deck-controls')).toBeNull()
      expect(element.querySelector('.li-deck-card')).toBeNull()
      expect(element.querySelector('.li-deck-show')).toBeNull()
      expect(all('.li-qrow').length).toBe(5)
      expect(text('.li-deck-heading')).toBe('Questions learners will see')
      expect(text('.li-deck-chip')).toBe('Question 1 of 5')
      expect(element.querySelector('.li-deck-responded-count')).toBeNull()

      const tabs: string[] = []
      component.tabChange.subscribe((tab: string) => tabs.push(tab))
      await click('.li-deck-link')
      expect(tabs).toEqual(['lobby'])
      expect(element.querySelector('.li-lobby')).toBeTruthy()
    })

    it('lets the cursor move through the questions before launch', async () => {
      setup({ status: 'WAITING' })
      await selectRow(3)
      expect(text('.li-deck-chip')).toBe('Question 4 of 5')
      expect(row(3).querySelector('.li-qbadge--filled')).toBeTruthy()
      expect(text('.li-deck-panel-question')).toBe('In a word?')
    })
  })

  describe('after launch, nothing pushed (frame 3)', () => {
    it('shows the controls, empty grey bars, "0 responded" and the footer', () => {
      setup({ participants: [] })
      expect(element.querySelector('.li-deck-banner')).toBeNull()
      expect(element.querySelector('.li-deck-prev')).toBeNull()
      expect(text('.li-deck-primary')).toBe('Start')
      expect(primary().disabled).toBe(false)
      expect(button('.li-deck-reveal').disabled).toBe(true)
      expect(element.querySelector('.li-deck-close')).toBeNull()
      expect(all('.li-deck-card .li-bar--empty').length).toBe(3)
      expect(text('.li-live-responded')).toBe('0 responded')
      expect(text('.li-live-footer-text')).toBe('0 learners joined · 0 responses received')
      // the timer starts off: no time limit and no stepper
      expect(button('.li-switch[aria-label="Timer"]').getAttribute('aria-checked')).toBe('false')
      expect(text('.li-qcard-meta')).toBe('Single choice · graded · 0 answered · No time limit')
      expect(element.querySelector('.li-stepper')).toBeNull()
      expect(button('.li-deck-show-toggle').disabled).toBe(true)
      expect(text('.li-deck-show-title')).toBe('Show live results on learners\' device')
      expect(text('.li-deck-show-hint')).toBe('Learners see how everyone is responding in real time')
      expect(chips()).toEqual(['', '', '', '', ''])
    })

    it('hides Prev on the first question and disables Next on the last', async () => {
      setup()
      await click('.li-deck-next')
      expect(text('.li-deck-chip')).toBe('Question 2 of 5')
      expect(element.querySelector('.li-deck-prev')).toBeTruthy()
      await click('.li-deck-prev')
      expect(text('.li-deck-chip')).toBe('Question 1 of 5')
      await selectRow(4)
      expect(button('.li-deck-next').disabled).toBe(true)
      expect(sent('PUSH_QUESTION')).toEqual([])
    })
  })

  describe('Start', () => {
    it('pushes the cursor question with the timer: Q1 Currently Showing, the countdown, and empty bars', async () => {
      setup({}, TIMER_30)
      await turnTimerOn()
      await click('.li-deck-primary')
      // protocol §5.2: option objects with the form's ids, the answer key as ids
      expect(sent('PUSH_QUESTION')).toEqual([{
        questionId: 'Q1',
        timerSec: 30,
        // the form's size, so learners can tell the last question
        questionCount: 5,
        question: {
          questionId: 'Q1', type: 'SINGLE', mode: 'GRADED', text: '<p>Which is <b>first</b>?</p>',
          options: [{ id: 'o1', text: 'Alpha' }, { id: 'o2', text: 'Beta' }, { id: 'o3', text: 'Gamma' }],
          correctOptionIds: ['o2'],
        },
      }])
      expect(chips()).toEqual(['Currently Showing', '', '', '', ''])
      expect(text('.li-qcard-text')).toBe('Which is first?')
      expect(text('.li-deck-card .li-countdown-text')).toBe('0:30')
      expect(text('.li-live-status')).toBe('Live')
      expect(text('.li-deck-primary')).toBe('Stop')
      expect(barValues()).toEqual(['0%(0)', '0%(0)', '0%(0)'])
      expect(button('.li-deck-show-toggle').disabled).toBe(false)
    })

    it('works with the RTS doc\'s bare reply {pushId, endsAt}: the page fills in which question it pushed', async () => {
      setup({ bareReplies: true })
      await click('.li-deck-primary')
      expect(fake.sent.length).toBe(1)
      expect(component.store.push()).toEqual(expect.objectContaining({ pushId: 'push-1', questionId: 'Q1', questionIndex: 0 }))
      expect(chips()).toEqual(['Currently Showing', '', '', '', ''])
      expect(text('.li-deck-primary')).toBe('Stop')
      // answers are open: no reveal yet
      expect(button('.li-deck-reveal').disabled).toBe(true)
    })

    it('sends each question\'s stored id (a UUID) as the socket\'s questionId, and places the push by it', async () => {
      const ids = ['8f1c2d3e-0000-4000-8000-000000000001', '8f1c2d3e-0000-4000-8000-000000000002']
      const questions = QUESTIONS.map((question, index) => (ids[index] ? { ...question, questionId: ids[index] } : question))
      setup({ bareReplies: true, questionIds: questions.map(question => question.questionId as string) }, null, false, questions)
      await click('.li-deck-primary')
      const [first] = sent('PUSH_QUESTION') as { questionId: string, question: { questionId: string } }[]
      expect(first.questionId).toBe(ids[0])
      expect(first.question.questionId).toBe(ids[0])
      expect(component.store.push()).toEqual(expect.objectContaining({ questionId: ids[0], questionIndex: 0 }))
      expect(chips()).toEqual(['Currently Showing', '', '', '', ''])
      await click('.li-deck-next')
      await click('.li-deck-primary')
      expect((sent('PUSH_QUESTION')[1] as { questionId: string }).questionId).toBe(ids[1])
      expect(component.store.push()).toEqual(expect.objectContaining({ questionId: ids[1], questionIndex: 1 }))
      expect(chips()).toEqual(['Completed', 'Currently Showing', '', '', ''])
      // a question with no stored id still goes out as Q<n>
      await click('.li-deck-next')
      await click('.li-deck-primary')
      expect((sent('PUSH_QUESTION')[2] as { questionId: string }).questionId).toBe('Q3')
    })

    it('after a page refresh: the questions this tab completed stay Completed next to the live one', () => {
      // what the tab remembered before the refresh (run memory): Q1 and Q2 ran in this room
      sessionStorage.setItem('li-run:ABC123', JSON.stringify({
        roomId: 'room-fake', launched: false,
        pushes: [{ pushId: 'push-a', questionId: 'Q1', questionIndex: 0 }, { pushId: 'push-b', questionId: 'Q2', questionIndex: 1 }],
      }))
      setup({ coordinatorEvents: true })
      fake.drive('PUSH_QUESTION', { questionId: 'Q3', questionIndex: 2, question: { type: 'TEXT', text: 'Why?' } })
      render()
      expect(chips()).toEqual(['Completed', 'Completed', 'Currently Showing', '', ''])
    })

    it('as on the real server (bare replies, no QUESTION_PUSHED to the deck): each question run is remembered', async () => {
      setup({ bareReplies: true, runTimer: false })
      await click('.li-deck-primary')
      await click('.li-deck-primary')
      component.next()
      render()
      await click('.li-deck-primary')
      const saved = JSON.parse(sessionStorage.getItem('li-run:ABC123') || 'null')
      expect(saved && saved.launched).toBe(true)
      expect(saved.pushes.map((push: any) => push.questionIndex)).toEqual([0])
      expect(chips()).toEqual(['Completed', 'Currently Showing', '', '', ''])
    })

    it('pushes with no time limit at first: the timer starts off', async () => {
      setup()
      expect(element.querySelector('.li-stepper')).toBeNull()
      await click('.li-deck-primary')
      expect(sent('PUSH_QUESTION')[0]).not.toHaveProperty('timerSec')
      expect(text('.li-deck-card .li-countdown-text')).toBe('No time limit')
      expect(text('.li-qcard-meta')).toContain('No time limit')
    })

    it('starts at 120 s when the timer is turned on, and pushes with it', async () => {
      setup()
      await turnTimerOn()
      expect(text('.li-stepper-seconds')).toBe('120')
      expect(text('.li-qcard-meta')).toBe('Single choice · graded · 0 answered · 120s timer')
      await click('.li-deck-primary')
      expect(sent('PUSH_QUESTION')[0].timerSec).toBe(120)
      expect(text('.li-deck-card .li-countdown-text')).toBe('2:00')
    })

    it('pushes with no time limit when the timer is turned off again', async () => {
      setup()
      await turnTimerOn()
      await click('.li-switch[aria-label="Timer"]')
      expect(element.querySelector('.li-stepper')).toBeNull()
      await click('.li-deck-primary')
      expect(sent('PUSH_QUESTION')[0]).not.toHaveProperty('timerSec')
    })

    it('starts at the host\'s defaultSec when the host sets one, clamped to the bounds', async () => {
      setup({}, { timer: { defaultSec: 5 } })
      await turnTimerOn()
      expect(text('.li-stepper-seconds')).toBe('10')
    })

    it('uses the stepper value for the next push', async () => {
      setup()
      await turnTimerOn()
      await click('.li-stepper-plus')
      await click('.li-stepper-plus')
      await click('.li-deck-primary')
      expect(sent('PUSH_QUESTION')[0].timerSec).toBe(140)
    })

    it('toasts and enables Start again when PUSH_QUESTION fails', async () => {
      setup({ failWith: { PUSH_QUESTION: 'NOT_LIVE' } })
      await click('.li-deck-primary')
      expect(snackBar.open).toHaveBeenCalledWith('That did not go through. Please try again.', undefined, { duration: 4000 })
      expect(text('.li-deck-primary')).toBe('Start')
      expect(primary().disabled).toBe(false)
      expect(chips()[0]).toBe('')
    })

    it('stays disabled until the reply, and toasts on a timeout', async () => {
      jest.useFakeTimers()
      setup({ holdRequests: true, requestTimeoutMs: 10000 })
      primary().click()
      render()
      expect(primary().disabled).toBe(true)
      jest.advanceTimersByTime(10000)
      await Promise.resolve()
      await Promise.resolve()
      render()
      expect(snackBar.open).toHaveBeenCalledWith('The live service did not respond. Please try again.', undefined, { duration: 4000 })
      expect(primary().disabled).toBe(false)
    })
  })

  it('shows live answers: "N responded", the leader dark blue, "41% (14)", and the footer', async () => {
    setup({}, TIMER_30)
    await turnTimerOn()
    await click('.li-deck-primary')
    fake.emit({ event: 'LIVE_STATS', data: { pushId: 'push-1', connected: 34, answered: 34 } })
    fake.emit({ event: 'LIVE_RESULTS', data: { pushId: 'push-1', total: 34, counts: [14, 20, 0] } })
    render()
    expect(text('.li-live-responded')).toBe('34 responded')
    expect(barValues()).toEqual(['41%(14)', '59%(20)', '0%(0)'])
    expect(element.querySelector('.li-deck-card .li-bar--leader')!.getAttribute('data-option-id')).toBe('o2')
    expect(all('.li-deck-card .li-bar--other').length).toBe(2)
    expect(text('.li-live-footer-text')).toBe('34 learners joined · 34 responses received')
    expect(text('.li-qcard-meta')).toBe('Single choice · graded · 34 answered · 30s timer')
  })

  it('follows another coordinator\'s push with the cursor', async () => {
    setup()
    expect(text('.li-deck-chip')).toBe('Question 1 of 5')
    fake.emit({
      event: 'QUESTION_PUSHED',
      data: { pushId: 'other', questionId: 'Q3', type: 'SINGLE', text: 'How do you feel?', options: ['Good', 'Meh'], answersOpen: true, endsAt: null },
    })
    render()
    expect(text('.li-deck-chip')).toBe('Question 3 of 5')
    expect(chips()).toEqual(['', '', 'Currently Showing', '', ''])
    expect(text('.li-deck-primary')).toBe('Stop')
  })

  it('refreshes "00:12 ago" every second on open-ended cards and "just now" every 30 s in the respondents list', async () => {
    jest.useFakeTimers()
    setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
    await selectRow(4)
    primary().click()
    await settle()
    fake.submitAnswer('u2', { text: 'More examples' })
    render()
    expect(text('.li-deck-card .li-answer-time')).toBe('00:00 ago')
    expect(text('.li-deck-respondent .li-person-time')).toBe('just now')
    jest.advanceTimersByTime(5000)
    render()
    expect(text('.li-deck-card .li-answer-time')).toBe('00:05 ago')
    jest.advanceTimersByTime(55000)
    render()
    expect(text('.li-deck-respondent .li-person-time')).toBe('1 min ago')
  })

  it('says "Ending soon" under the configured endingSoonSec', async () => {
    jest.useFakeTimers()
    setup({}, { ...TIMER_30, endingSoonSec: 20 })
    await turnTimerOn()
    primary().click()
    await settle()
    const countdown = () => element.querySelector('.li-deck-card .li-countdown') as HTMLElement
    jest.advanceTimersByTime(9000)
    render()
    expect(countdown().getAttribute('data-state')).toBe('running')
    jest.advanceTimersByTime(2000)
    render()
    expect(countdown().getAttribute('data-state')).toBe('ending-soon')
    expect(text('.li-deck-card .li-countdown-soon')).toBe('Ending soon')
  })

  it('stops and resumes answers on the same button, resuming with the current timer', async () => {
    setup({}, TIMER_30)
    await turnTimerOn()
    await click('.li-deck-primary')
    await click('.li-deck-primary')
    expect(sent('STOP_ANSWERS')).toEqual([{ pushId: 'push-1', reason: 'BY_COORDINATOR' }])
    expect(text('.li-live-closed')).toBe('Results closed')
    expect(text('.li-deck-primary')).toBe('Resume')
    expect(text('.li-live-status')).toBe('Closed')
    expect(element.querySelector('.li-deck-card .li-countdown--closed')).toBeTruthy()

    await click('.li-stepper-plus')
    await click('.li-deck-primary')
    expect(sent('RESUME_ANSWERS')).toEqual([{ pushId: 'push-1', timerSec: 40 }])
    expect(element.querySelector('.li-live-closed')).toBeNull()
    expect(text('.li-deck-primary')).toBe('Stop')
    expect(text('.li-deck-card .li-countdown-text')).toBe('0:40')
    expect(text('.li-qcard-meta')).toBe('Single choice · graded · 0 answered · 40s timer')

    // resumed with the timer off: no limit
    await click('.li-deck-primary')
    await click('.li-switch[aria-label="Timer"]')
    await click('.li-deck-primary')
    expect(sent('RESUME_ANSWERS')[1]).toEqual({ pushId: 'push-1' })
    expect(text('.li-qcard-meta')).toBe('Single choice · graded · 0 answered · No time limit')
  })

  it('closes answers itself with STOP_ANSWERS reason TIMER at 0, as the server keeps no timer (protocol §8)', async () => {
    jest.useFakeTimers()
    setup({ runTimer: false }, TIMER_30)
    await turnTimerOn()
    primary().click()
    await settle()
    jest.advanceTimersByTime(29000)
    expect(sent('STOP_ANSWERS')).toEqual([])
    render()
    expect(button('.li-deck-reveal').disabled).toBe(true)
    jest.advanceTimersByTime(2000)
    await settle()
    expect(sent('STOP_ANSWERS')).toEqual([{ pushId: 'push-1', reason: 'TIMER' }])
    render()
    expect(text('.li-live-closed')).toBe('Results closed')
    // times up: Reveal Answer turns on
    expect(button('.li-deck-reveal').disabled).toBe(false)
    expect(component.store.push()!.closedReason).toBe('TIMER')
    // once per push and deadline
    jest.advanceTimersByTime(5000)
    await settle()
    expect(sent('STOP_ANSWERS')).toHaveLength(1)
  })

  it('shows 0:00, Results closed and Resume when the timer runs out', async () => {
    jest.useFakeTimers()
    setup({}, TIMER_30)
    await turnTimerOn()
    primary().click()
    await settle()
    jest.advanceTimersByTime(30000)
    render()
    expect(text('.li-deck-card .li-countdown-text')).toBe('0:00')
    expect(text('.li-live-closed')).toBe('Results closed')
    expect(text('.li-deck-primary')).toBe('Resume')
    expect(component.store.push()!.closedReason).toBe('TIMER')
  })

  it('moves to the next question: Q1 Completed with its last results read-only, Q2 Currently Showing, results reset', async () => {
    setup()
    await click('.li-deck-primary')
    fake.submitAnswer('u1', { choice: [1] })
    fake.submitAnswer('u2', { choice: [0] })
    render()
    await click('.li-deck-next')
    // the cursor moved, nothing was sent
    expect(sent('PUSH_QUESTION').length).toBe(1)
    expect(chips()).toEqual(['Currently Showing', '', '', '', ''])
    expect(text('.li-deck-primary')).toBe('Start')
    await click('.li-deck-primary')
    expect(sent('PUSH_QUESTION')[1]).toEqual(expect.objectContaining({ questionId: 'Q2' }))
    expect(chips()).toEqual(['Completed', 'Currently Showing', '', '', ''])
    expect(text('.li-live-responded')).toBe('0 responded')
    expect(barValues()).toEqual(['0%(0)', '0%(0)', '0%(0)'])

    await click('.li-deck-prev')
    expect(text('.li-live-status')).toBe('Completed')
    expect(text('.li-live-responded')).toBe('2 responded')
    expect(barValues()).toEqual(['50%(1)', '50%(1)', '0%(0)'])
    expect(text('.li-live-closed')).toBe('Results closed')
    expect(element.querySelector('.li-deck-card sb-uic-li-countdown')).toBeNull()
    expect(text('.li-deck-primary')).toBe('Start')
    expect(primary().disabled).toBe(true)
  })

  it('says which question learners see while another one is selected, and labels the preview', async () => {
    setup()
    await click('.li-deck-primary')
    expect(element.querySelector('.li-deck-banner--preview')).toBeNull()

    await click('.li-deck-next')
    expect(text('.li-deck-banner--preview .li-banner-text')).toBe('Learners still see Q1. Press Start to show Q2.')
    expect(text('.li-live-status')).toBe('Preview')

    await click('.li-deck-primary')
    expect(element.querySelector('.li-deck-banner--preview')).toBeNull()
    await click('.li-deck-prev')
    expect(text('.li-deck-banner--preview .li-banner-text')).toBe('Q1 is completed. Learners still see Q2.')
    expect(text('.li-live-status')).toBe('Completed')
  })

  describe('Reveal', () => {
    it('reveals a graded question: the correct bar green, the others in their live colours, then disables itself', async () => {
      setup()
      await click('.li-deck-primary')
      fake.submitAnswer('u1', { choice: [0] })
      render()
      // still taking answers: the key stays hidden
      expect(button('.li-deck-reveal').disabled).toBe(true)
      await click('.li-deck-primary')
      expect(sent('STOP_ANSWERS').length).toBe(1)
      expect(button('.li-deck-reveal').disabled).toBe(false)
      await click('.li-deck-reveal')
      expect(sent('REVEAL_ANSWER')).toEqual([{ pushId: 'push-1' }])
      expect(element.querySelector('.li-deck-card .li-bar--correct')!.getAttribute('data-option-id')).toBe('o2')
      expect(all('.li-deck-card .li-bar--leader, .li-deck-card .li-bar--other').map(bar => bar.getAttribute('data-option-id'))).toEqual(['o1', 'o3'])
      expect(button('.li-deck-reveal').disabled).toBe(true)
    })

    it('reveals every correct option of a graded multiple choice', async () => {
      setup()
      await click('.li-deck-next')
      await click('.li-deck-primary')
      await click('.li-deck-primary')
      await click('.li-deck-reveal')
      expect(all('.li-deck-card .li-bar--correct').map(bar => bar.getAttribute('data-option-id'))).toEqual(['o1', 'o3'])
    })

    it.each([[2, 'poll'], [3, 'word cloud']])('reveals question %i (%s) once answers close', async index => {
      setup()
      await selectRow(index)
      await click('.li-deck-primary')
      expect(chips()[index]).toBe('Currently Showing')
      // still taking answers
      expect(button('.li-deck-reveal').disabled).toBe(true)
      await click('.li-deck-primary')
      // nothing to reveal until live results are on: there is no answer key
      expect(button('.li-deck-reveal').disabled).toBe(true)
      await click('.li-deck-show-toggle')
      expect(button('.li-deck-reveal').disabled).toBe(false)
      await click('.li-deck-reveal')
      // learners get the final results; REVEAL_ANSWER would be NOT_GRADED
      expect(sent('SHOW_RESULTS')).toEqual([{ pushId: 'push-1' }, { pushId: 'push-1' }])
      expect(sent('REVEAL_ANSWER')).toEqual([])
      expect(component.store.resultsFinal()).toBe(true)
      expect(button('.li-deck-reveal').disabled).toBe(true)
    })

    it('reveals an open-ended question with REVEAL_ANSWER once answers close: learners get the answers', async () => {
      setup()
      await selectRow(4)
      await click('.li-deck-primary')
      expect(button('.li-deck-reveal').disabled).toBe(true)
      await click('.li-deck-primary')
      // no live results needed: the answers ride on ANSWER_REVEALED
      expect(button('.li-deck-reveal').disabled).toBe(false)
      await click('.li-deck-reveal')
      expect(sent('SHOW_RESULTS')).toEqual([])
      expect(sent('REVEAL_ANSWER')).toEqual([{ pushId: 'push-1' }])
      expect(component.store.revealed()).toBe(true)
      expect(button('.li-deck-reveal').disabled).toBe(true)
    })

    it('with live results on, reveals an open-ended question: final results, then REVEAL_ANSWER', async () => {
      setup()
      await selectRow(4)
      await click('.li-deck-primary')
      fake.submitAnswer('u1', { text: 'My idea' })
      render()
      await click('.li-deck-primary')
      await click('.li-deck-show-toggle')
      await click('.li-deck-reveal')
      expect(sent('SHOW_RESULTS')).toEqual([{ pushId: 'push-1' }, { pushId: 'push-1' }])
      expect(sent('REVEAL_ANSWER')).toEqual([{ pushId: 'push-1' }])
      // the coordinator keeps its list with names
      expect(component.store.textAnswers().map(answer => answer.name)).toEqual(['Anita Sharma'])
      expect(button('.li-deck-reveal').disabled).toBe(true)
    })

    it('keeps a revealed poll\'s bars in their live colours: there is no answer key', async () => {
      setup()
      await selectRow(2)
      await click('.li-deck-primary')
      fake.submitAnswer('u1', { choice: [0] })
      render()
      await click('.li-deck-primary')
      await click('.li-deck-show-toggle')
      await click('.li-deck-reveal')
      expect(all('.li-deck-card .li-bar--muted').length).toBe(0)
      expect(all('.li-deck-card .li-bar--correct').length).toBe(0)
    })

    it('is disabled for a question that is not live', async () => {
      setup()
      await click('.li-deck-primary')
      await click('.li-deck-next')
      expect(button('.li-deck-reveal').disabled).toBe(true)
    })

    it.each([[0, 'graded'], [2, 'poll'], [3, 'word cloud'], [4, 'open-ended']])(
      'removes Resume once question %i (%s) is revealed', async index => {
        setup()
        await selectRow(index)
        await click('.li-deck-primary')
        await click('.li-deck-primary')
        await click('.li-deck-show-toggle')
        expect(text('.li-deck-primary')).toBe('Resume')
        await click('.li-deck-reveal')
        expect(element.querySelector('.li-deck-primary')).toBeNull()
      })

    it('brings Start back on the next question, and stays without Resume on the revealed one', async () => {
      setup()
      await click('.li-deck-primary')
      await click('.li-deck-primary')
      await click('.li-deck-reveal')
      await click('.li-deck-next')
      expect(text('.li-deck-primary')).toBe('Start')
      expect(button('.li-deck-primary').disabled).toBe(false)
      await click('.li-deck-prev')
      expect(element.querySelector('.li-deck-primary')).toBeNull()
      await click('.li-deck-next')
      await click('.li-deck-primary')
      expect(text('.li-deck-primary')).toBe('Stop')
      await click('.li-deck-primary')
      expect(text('.li-deck-primary')).toBe('Resume')
    })

    it('has no Resume after a rejoin on a revealed question (SESSION_STATE)', async () => {
      setup()
      await click('.li-deck-primary')
      await click('.li-deck-primary')
      await click('.li-deck-reveal')
      fake.simulateClose(1006)
      await fixture.whenStable()
      render()
      expect(fake.passCount).toBe(2)
      expect(component.store.revealed()).toBe(true)
      expect(element.querySelector('.li-deck-primary')).toBeNull()
    })
  })

  it('shows a word cloud sized by count', async () => {
    setup()
    await selectRow(3)
    await click('.li-deck-primary')
    // maxChars capped at the protocol's 20 per word (§5.2)
    expect(sent('PUSH_QUESTION')[0]).toEqual({
      questionId: 'Q4', questionCount: 5, question: { questionId: 'Q4', type: 'WORD_CLOUD', text: 'In a word?', maxChars: 20 },
    })
    fake.submitAnswer('u1', { words: ['design', 'flow'] })
    fake.submitAnswer('u2', { words: ['design'] })
    render()
    const words = all('.li-deck-card .li-cloud-word')
    expect(words.map(word => word.textContent!.trim()).sort()).toEqual(['design', 'flow'])
    const size = (word: string) => parseInt((element.querySelector(`.li-deck-card [data-word="${word}"]`) as HTMLElement).style.fontSize, 10)
    expect(size('design')).toBeGreaterThan(size('flow'))
  })

  it('shows open-ended answers as text cards with name and time, newest first', async () => {
    setup()
    await selectRow(4)
    await click('.li-deck-primary')
    fake.submitAnswer('u1', { text: 'First <b>answer</b>' })
    fake.submitAnswer('u2', { text: 'Second' })
    render()
    const cards = all('.li-deck-card .li-answer')
    expect(cards.map(card => text('.li-answer-text', card))).toEqual(['Second', 'First <b>answer</b>'])
    expect(cards.map(card => text('.li-answer-name', card))).toEqual(['Rahul Verma', 'Anita Sharma'])
    expect(text('.li-answer-time', cards[0])).toBe('00:00 ago')
    expect(element.querySelector('.li-deck-card .li-answer b')).toBeNull()
  })

  describe('Show live results', () => {
    it('sends SHOW_RESULTS and stays usable; a server without HIDE_RESULTS: off holds from the next question, no error', async () => {
      setup()
      await click('.li-deck-primary')
      await click('.li-deck-show-toggle')
      expect(sent('SHOW_RESULTS')).toEqual([{ pushId: 'push-1' }])
      const toggle = button('.li-deck-show-toggle')
      expect(toggle.getAttribute('aria-checked')).toBe('true')
      expect(toggle.disabled).toBe(false)
      expect(text('.li-deck-show-hint')).toBe('Learners see how everyone is responding in real time')
      await click('.li-deck-show-toggle')
      expect(sent('HIDE_RESULTS')).toEqual([{ pushId: 'push-1' }])
      expect(snackBar.open).not.toHaveBeenCalled()
      expect(toggle.getAttribute('aria-checked')).toBe('false')
      expect(toggle.disabled).toBe(false)
      expect(text('.li-deck-show-hint')).toContain('Off from the next question.')
      await click('.li-deck-next')
      await click('.li-deck-primary')
      expect(toggle.getAttribute('aria-checked')).toBe('false')
      expect(sent('SHOW_RESULTS')).toEqual([{ pushId: 'push-1' }])
    })

    it('is disabled by Reveal Answer, and usable again for the next question before it starts', async () => {
      setup()
      await click('.li-deck-primary')
      await click('.li-deck-show-toggle')
      await click('.li-deck-primary')
      expect(button('.li-deck-show-toggle').disabled).toBe(false)
      await click('.li-deck-reveal')
      expect(button('.li-deck-show-toggle').disabled).toBe(true)
      expect(button('.li-deck-show-toggle').getAttribute('aria-checked')).toBe('true')
      await click('.li-deck-next')
      expect(button('.li-deck-show-toggle').disabled).toBe(false)
      const before = sent('SHOW_RESULTS').length
      await click('.li-deck-show-toggle')
      await click('.li-deck-primary')
      expect(button('.li-deck-show-toggle').getAttribute('aria-checked')).toBe('false')
      expect(sent('SHOW_RESULTS').length).toBe(before)
    })

    it('keeps a poll from being revealed while it is off', async () => {
      setup()
      await selectRow(2)
      await click('.li-deck-primary')
      await click('.li-deck-show-toggle')
      await click('.li-deck-primary')
      await click('.li-deck-show-toggle')
      expect(button('.li-deck-reveal').disabled).toBe(true)
      await click('.li-deck-show-toggle')
      expect(sent('SHOW_RESULTS')).toEqual([{ pushId: 'push-1' }])
      await click('.li-deck-reveal')
      expect(component.store.resultsFinal()).toBe(true)
      expect(button('.li-deck-show-toggle').disabled).toBe(true)
    })

    it('remembers the choice for a page refresh', async () => {
      setup()
      await click('.li-deck-primary')
      await click('.li-deck-show-toggle')
      const saved = () => JSON.parse(sessionStorage.getItem('li-run:ABC123') || 'null').showResults
      expect(saved()).toBe(true)
      await click('.li-deck-show-toggle')
      expect(saved()).toBe(false)
    })

    it('sends HIDE_RESULTS to turn it off with hideResults (B12)', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      await click('.li-deck-primary')
      await click('.li-deck-show-toggle')
      expect(button('.li-deck-show-toggle').disabled).toBe(false)
      await click('.li-deck-show-toggle')
      expect(sent('HIDE_RESULTS')).toEqual([{ pushId: 'push-1' }])
      expect(button('.li-deck-show-toggle').getAttribute('aria-checked')).toBe('false')
    })

    it('takes a carried-over choice back from learners when off, and shows it to them again when on', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      await selectRow(1)
      await click('.li-deck-primary')
      await click('.li-deck-show-toggle')
      await click('.li-deck-next')
      await click('.li-deck-primary')
      expect(component.store.resultsShown()).toBe(true)
      await click('.li-deck-primary')
      await click('.li-deck-show-toggle')
      expect(sent('HIDE_RESULTS')).toEqual([{ pushId: 'push-2' }])
      expect(component.store.resultsShown()).toBe(false)
      expect(text('.li-deck-show-hint')).not.toContain('Off from the next question.')
      await click('.li-deck-show-toggle')
      // answers are closed, but this is the switch, not the Reveal
      expect(component.store.resultsShown()).toBe(true)
      expect(component.store.resultsFinal()).toBe(false)
    })

    it('leaves the switch on and says so when HIDE_RESULTS fails', async () => {
      setup({ features: ALL_FEATURES, failWith: { HIDE_RESULTS: 'INTERNAL' } }, { features: ALL_FEATURES })
      await click('.li-deck-primary')
      await click('.li-deck-show-toggle')
      await click('.li-deck-show-toggle')
      expect(button('.li-deck-show-toggle').getAttribute('aria-checked')).toBe('true')
      expect(snackBar.open).toHaveBeenCalledTimes(1)
    })

    it('re-sends SHOW_RESULTS before REVEAL_ANSWER, so learners get the final counts with the answer', async () => {
      setup()
      await click('.li-deck-primary')
      await click('.li-deck-show-toggle')
      fake.submitAnswer('u1', { choice: [1] })
      render()
      await click('.li-deck-primary')
      await click('.li-deck-reveal')
      expect(sent('SHOW_RESULTS')).toEqual([{ pushId: 'push-1' }, { pushId: 'push-1' }])
      expect(sent('REVEAL_ANSWER')).toEqual([{ pushId: 'push-1' }])
      expect(button('.li-deck-reveal').disabled).toBe(true)
    })

    it('carries over to the next question', async () => {
      setup()
      await click('.li-deck-primary')
      await click('.li-deck-show-toggle')
      await click('.li-deck-next')
      await click('.li-deck-primary')
      expect(button('.li-deck-show-toggle').getAttribute('aria-checked')).toBe('true')
      expect(button('.li-deck-show-toggle').disabled).toBe(false)
      expect(sent('SHOW_RESULTS')).toEqual([{ pushId: 'push-1' }, { pushId: 'push-2' }])
      expect(component.store.resultsShown()).toBe(true)
    })
  })

  describe('Timer while answers are open', () => {
    it('sends UPDATE_TIMER with updateTimer (B7), null for no limit', async () => {
      setup({ features: ALL_FEATURES }, { ...TIMER_30, features: ALL_FEATURES })
      await turnTimerOn()
      await click('.li-deck-primary')
      await click('.li-stepper-plus')
      expect(sent('UPDATE_TIMER')).toEqual([{ pushId: 'push-1', timerSec: 40 }])
      expect(text('.li-deck-card .li-countdown-text')).toBe('0:40')
      expect(text('.li-qcard-meta')).toBe('Single choice · graded · 0 answered · 40s timer')
      await click('.li-switch[aria-label="Timer"]')
      expect(sent('UPDATE_TIMER')[1]).toEqual({ pushId: 'push-1', timerSec: null })
      expect(text('.li-deck-card .li-countdown-text')).toBe('No time limit')
      expect(text('.li-qcard-meta')).toBe('Single choice · graded · 0 answered · No time limit')
      expect(element.querySelector('.li-deck-hint')).toBeNull()
    })

    it('changes the live question at once without updateTimer, by RESUME_ANSWERS on the open push (protocol §8)', async () => {
      setup({}, TIMER_30)
      await turnTimerOn()
      await click('.li-deck-primary')
      await click('.li-stepper-minus')
      expect(fake.sent.map(item => item.event)).not.toContain('UPDATE_TIMER')
      expect(sent('RESUME_ANSWERS')).toEqual([{ pushId: 'push-1', timerSec: 20 }])
      expect(text('.li-deck-card .li-countdown-text')).toBe('0:20')
      expect(text('.li-qcard-meta')).toBe('Single choice · graded · 0 answered · 20s timer')
      expect(element.querySelector('.li-deck-hint')).toBeNull()
      await click('.li-deck-next')
      await click('.li-deck-primary')
      expect(sent('PUSH_QUESTION')[1].timerSec).toBe(20)
    })

    it('adds +10s to the time left: 5s left becomes 15s', async () => {
      jest.useFakeTimers()
      setup({}, TIMER_30)
      await turnTimerOn()
      await click('.li-deck-primary')
      jest.advanceTimersByTime(25000)
      await click('.li-stepper-plus')
      expect(sent('RESUME_ANSWERS')).toEqual([{ pushId: 'push-1', timerSec: 15 }])
      expect(text('.li-deck-card .li-countdown-text')).toBe('0:15')
      expect(text('.li-qcard-meta')).toBe('Single choice · graded · 0 answered · 40s timer')
      jest.advanceTimersByTime(10000)
      render()
      expect(text('.li-deck-card .li-countdown-text')).toBe('0:05')
      expect(sent('STOP_ANSWERS')).toEqual([])
    })

    it('adds quick clicks up before the reply: two +10s with 5s left give 25s', async () => {
      jest.useFakeTimers()
      setup({}, TIMER_30)
      await turnTimerOn()
      await click('.li-deck-primary')
      jest.advanceTimersByTime(25000)
      // the page re-renders after each click, before the first reply
      button('.li-stepper-plus').click()
      render()
      button('.li-stepper-plus').click()
      await settle()
      expect(sent('RESUME_ANSWERS').map(data => data.timerSec)).toEqual([15, 25])
      expect(text('.li-deck-card .li-countdown-text')).toBe('0:25')
      expect(text('.li-qcard-meta')).toBe('Single choice · graded · 0 answered · 50s timer')
    })

    it('turns the limit off and on again for the live question', async () => {
      setup({}, TIMER_30)
      await turnTimerOn()
      await click('.li-deck-primary')
      await click('.li-switch[aria-label="Timer"]')
      expect(sent('RESUME_ANSWERS')).toEqual([{ pushId: 'push-1' }])
      expect(text('.li-deck-card .li-countdown-text')).toBe('No time limit')
      expect(text('.li-qcard-meta')).toBe('Single choice · graded · 0 answered · No time limit')
      await click('.li-switch[aria-label="Timer"]')
      expect(sent('RESUME_ANSWERS')[1]).toEqual({ pushId: 'push-1', timerSec: 30 })
      expect(text('.li-deck-card .li-countdown-text')).toBe('0:30')
    })

    it('stops the running countdown when the timer goes off mid-question: no limit, never closed by the timer', async () => {
      jest.useFakeTimers()
      setup({}, TIMER_30)
      await turnTimerOn()
      await click('.li-deck-primary')
      jest.advanceTimersByTime(25000)
      render()
      expect(text('.li-deck-card .li-countdown-text')).toBe('0:05')
      await click('.li-switch[aria-label="Timer"]')
      expect(sent('RESUME_ANSWERS')).toEqual([{ pushId: 'push-1' }])
      expect(text('.li-deck-card .li-countdown-text')).toBe('No time limit')
      jest.advanceTimersByTime(60000)
      render()
      expect(text('.li-deck-card .li-countdown-text')).toBe('No time limit')
      expect(sent('STOP_ANSWERS')).toEqual([])
    })

    it('sends nothing when no question is live', async () => {
      setup({}, TIMER_30)
      await turnTimerOn()
      await click('.li-stepper-plus')
      expect(sent('RESUME_ANSWERS')).toEqual([])
      expect(element.querySelector('.li-deck-hint')).toBeNull()
    })
  })

  describe('Close Session', () => {
    it('shows on the last question, confirms, ends for everyone and turns the controls off', async () => {
      setup()
      expect(element.querySelector('.li-deck-close')).toBeNull()
      await selectRow(4)
      await click('.li-deck-primary')
      expect(text('.li-deck-close')).toBe('Close Session')
      await click('.li-deck-close')
      expect(dialog.open).toHaveBeenCalledTimes(1)
      expect(dialog.open.mock.calls[0][0]).toBe(LiConfirmDialogComponent)
      expect(dialog.open.mock.calls[0][1].data).toEqual({
        description: 'Close this session for everyone? Learners can no longer respond.',
        confirmLabel: 'Close Session',
        cancelLabel: 'Cancel',
        type: 'warning',
        iconName: 'stop_circle',
      })
      expect(sent('END_SESSION')).toEqual([{}])
      expect(text('.li-deck-banner--closed .li-banner-text')).toBe('Session closed - Responses are no longer being collected.')
      expect(text('.li-run-status')).toBe('Ended')
      expect(button('.li-deck-close').disabled).toBe(true)
      expect(primary().disabled).toBe(true)
      expect(button('.li-deck-reveal').disabled).toBe(true)
      expect(button('.li-deck-show-toggle').disabled).toBe(true)
      expect(button('.li-switch[aria-label="Timer"]').disabled).toBe(true)
      expect(chips()[4]).toBe('Completed')
      expect(text('.li-live-status')).toBe('Completed')
    })

    it('sends nothing when the room changed while the confirmation was open', async () => {
      setup()
      await selectRow(4)
      const closed = new Subject<boolean>()
      dialog.open.mockImplementation(() => ({ afterClosed: () => closed }))
      button('.li-deck-close').click()
      fixture.componentRef.setInput('context', { ...context, sessionId: 'session-2' })
      render()
      closed.next(true)
      closed.complete()
      await settle()
      expect(sent('END_SESSION')).toEqual([])
      expect(fake.sent.map(item => item.event)).toEqual(['LEAVE'])
    })

    it('renders the real confirmation dialog and ends the session from its confirm button', async () => {
      setup({}, null, true)
      await selectRow(4)
      await click('.li-deck-close')
      const overlay = TestBed.inject(OverlayContainer).getContainerElement()
      expect(text('.li-confirm-text', overlay)).toBe('Close this session for everyone? Learners can no longer respond.')
      expect(text('.li-confirm-yes', overlay)).toBe('Close Session')
      expect(text('.li-confirm-cancel', overlay)).toBe('Cancel')
      expect(overlay.querySelector('.li-confirm-icon')!.classList).toContain('li-confirm-icon--warning')
      expect(sent('END_SESSION')).toEqual([])
      ;(overlay.querySelector('.li-confirm-yes') as HTMLButtonElement).click()
      await fixture.whenStable()
      await settle()
      expect(sent('END_SESSION')).toEqual([{}])
      expect(text('.li-run-status')).toBe('Ended')
    })

    it('does nothing when the confirmation is cancelled', async () => {
      setup()
      await selectRow(4)
      dialogAnswer = false
      await click('.li-deck-close')
      expect(sent('END_SESSION')).toEqual([])
      expect(element.querySelector('.li-deck-banner--closed')).toBeNull()
    })
  })

  describe('who responded panel', () => {
    const EXTRA = ['Kiran Rao', 'Meena Iyer', 'Arjun Das'].map((name, index) => ({ userId: `u${index + 4}`, name }))

    function cards(): HTMLElement[] {
      return all('.li-deck-respondent-groups .li-rg-card')
    }

    function card(id: string): HTMLElement {
      return element.querySelector(`.li-deck-respondent-groups .li-rg-card[data-group-id="${id}"]`) as HTMLElement
    }

    function cardRows(id: string): string[] {
      return Array.from(card(id).querySelectorAll('.li-rg-name')).map(item => item.getAttribute('data-user-id') || '')
    }

    function cardSummary(): string[] {
      return cards().map(item => `${item.getAttribute('data-group-id')}:${text('.li-rg-count', item)}:${cardRows(item.getAttribute('data-group-id')!).join(',')}`)
    }

    it('groups a single choice question by option, newest first, under "N people responded" (B8)', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      await click('.li-deck-primary')
      expect(text('.li-deck-panel-heading')).toContain('Who responded')
      expect(text('.li-deck-responded-count')).toBe('0 people responded')
      // every option has a card, even with nobody on it
      expect(cardSummary()).toEqual(['o1:0:', 'o2:0:', 'o3:0:'])
      fake.submitAnswer('u1', { choice: [0] })
      fake.submitAnswer('u3', { choice: [1] })
      fake.submitAnswer('u2', { choice: [1] })
      render()
      expect(text('.li-deck-chip')).toBe('Question 1 of 5')
      expect(text('.li-deck-panel-question')).toBe('Which is first?')
      expect(text('.li-deck-responded-count')).toBe('3 people responded')
      expect(cardSummary()).toEqual(['o1:1:u1', 'o2:2:u2,u3', 'o3:0:'])
      expect(text('.li-rg-letter', card('o2'))).toBe('B')
      expect(text('.li-rg-text', card('o2'))).toBe('Beta')
      // names only, comma-separated: no time, no avatar
      expect(text('.li-rg-names', card('o2'))).toBe('Rahul Verma, Priya Nair')
      expect(card('o2').querySelector('.li-person-time, .li-person-avatar, sb-uic-li-person-row')).toBeNull()
      expect(element.querySelector('.li-deck-respondents')).toBeNull()
    })

    it('shows 5 names and "+1 more" when 6 choose B, and opens the full list in a dialog', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      EXTRA.forEach(person => fake.addParticipant(person))
      await click('.li-deck-primary')
      ;['u1', 'u2', 'u3', 'u4', 'u5', 'u6'].forEach(userId => fake.submitAnswer(userId, { choice: [1] }))
      render()
      expect(text('.li-rg-count', card('o2'))).toBe('6')
      expect(cardRows('o2')).toEqual(['u6', 'u5', 'u4', 'u3', 'u2'])
      expect(text('.li-rg-more', card('o2'))).toBe('+1 more')
      expect(card('o1').querySelector('.li-rg-more')).toBeNull()
      ;(card('o2').querySelector('.li-rg-more') as HTMLButtonElement).click()
      expect(dialog.open).toHaveBeenCalledTimes(1)
      const [opened, settings] = dialog.open.mock.calls[0]
      expect(opened).toBe(LiRespondentsDialogComponent)
      expect(settings.data.group.id).toBe('o2')
      expect(settings.data.group.rows.map((item: any) => item.person.userId)).toEqual(['u6', 'u5', 'u4', 'u3', 'u2', 'u1'])
      // named by the dialog's heading, and closed with the coordinator
      expect(settings.ariaLabelledBy).toBe('li-rd-title')
      const ref = dialog.open.mock.results[0].value
      fixture.destroy()
      expect(ref.close).toHaveBeenCalledTimes(1)
    })

    it('keeps a completed question\'s respondents in run memory: only what the cards show', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      await click('.li-deck-primary')
      fake.submitAnswer('u1', { choice: [0] })
      fake.submitAnswer('u2', { choice: [1] })
      await click('.li-deck-primary')
      component.next()
      render()
      await click('.li-deck-primary')
      const saved = JSON.parse(sessionStorage.getItem('li-run:ABC123') || 'null')
      const first = saved.pushes.find((push: any) => push.questionIndex === 0)
      expect(first.respondents.map((person: any) => person.userId)).toEqual(['u2', 'u1'])
      first.respondents.forEach((person: any) => {
        expect(Object.keys(person).every(key => ['userId', 'name', 'connected', 'choice', 'isCorrect', 'words'].indexOf(key) >= 0)).toBe(true)
      })
      expect(first.respondents[0]).toEqual(expect.objectContaining({ name: 'Rahul Verma', choice: ['o2'] }))
    })

    it('after a page refresh: a completed question\'s cards come back from run memory, by option and by verdict', async () => {
      sessionStorage.setItem('li-run:ABC123', JSON.stringify({
        roomId: 'room-fake', launched: false,
        pushes: [
          {
            pushId: 'push-a', questionId: 'Q1', questionIndex: 0, total: 2,
            respondents: [
              { userId: 'u2', name: 'Rahul Verma', connected: true, choice: ['o2'] },
              { userId: 'u1', name: 'Anita Sharma', connected: true, choice: ['o2'] },
            ],
          },
          {
            pushId: 'push-b', questionId: 'Q2', questionIndex: 1, total: 2,
            respondents: [
              { userId: 'u3', name: 'Priya Nair', connected: true, choice: ['o1', 'o3'], isCorrect: true },
              { userId: 'u1', name: 'Anita Sharma', connected: true, choice: ['o2'], isCorrect: false },
            ],
          },
        ],
      }))
      // without B14 the run memory is what keeps the completed questions (with B14 the server list replaces it)
      const features = { ...ALL_FEATURES, questionProgress: false }
      setup({ coordinatorEvents: true, features }, { features })
      fake.drive('PUSH_QUESTION', { questionId: 'Q3', questionIndex: 2, question: { type: 'SINGLE_CHOICE', text: 'Pick', options: [{ id: 'p1', text: 'One' }] } })
      render()
      await selectRow(0)
      expect(text('.li-deck-responded-count')).toBe('2 people responded')
      expect(cardSummary()).toEqual(['o1:0:', 'o2:2:u2,u1', 'o3:0:'])
      expect(text('.li-rg-names', card('o2'))).toBe('Rahul Verma, Anita Sharma')
      await selectRow(1)
      expect(cards().map(item => item.getAttribute('data-group-id'))).toEqual(['correct', 'incorrect'])
      expect(text('.li-rg-names', card('correct'))).toBe('Priya Nair (A, C)')
      expect(text('.li-rg-names', card('incorrect'))).toBe('Anita Sharma (B)')
    })

    it('puts a wrong multiple choice answer on the Incorrect card, once', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      await click('.li-deck-next')
      await click('.li-deck-primary')
      fake.submitAnswer('u1', { choice: [1, 2] })
      render()
      expect(cardSummary()).toEqual(['correct::', 'incorrect::u1'])
      expect(text('.li-rg-text', card('correct'))).toBe('Correct · 0')
      expect(text('.li-rg-text', card('incorrect'))).toBe('Incorrect · 1')
      expect(text('.li-rg-names', card('incorrect'))).toBe('Anita Sharma (B, C)')
    })

    it('rebuilds the same cards from SESSION_STATE responderGroups after a reconnect', async () => {
      jest.useFakeTimers()
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      primary().click()
      await settle()
      fake.submitAnswer('u1', { choice: [0] })
      fake.submitAnswer('u3', { choice: [1] })
      render()
      const before = cardSummary()
      expect(before).toEqual(['o1:1:u1', 'o2:1:u3', 'o3:0:'])
      fake.simulateClose(1006)
      jest.advanceTimersByTime(10)
      await settle()
      expect(fake.passCount).toBe(2)
      expect(text('.li-deck-responded-count')).toBe('2 people responded')
      expect(cardSummary()).toEqual(before)
    })

    it('shows a completed question\'s groups from its summary', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      await click('.li-deck-primary')
      fake.submitAnswer('u1', { choice: [0] })
      fake.submitAnswer('u2', { choice: [1] })
      render()
      await click('.li-deck-next')
      await click('.li-deck-primary')
      await click('.li-deck-prev')
      expect(text('.li-deck-chip')).toBe('Question 1 of 5')
      expect(text('.li-deck-responded-count')).toBe('2 people responded')
      expect(cardSummary()).toEqual(['o1:1:u1', 'o2:1:u2', 'o3:0:'])
      expect(card('o2').classList).toContain('li-rg-card--correct')
    })

    it('greens the correct card from the first answer, before any reveal; a poll has no green card', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      await click('.li-deck-primary')
      fake.submitAnswer('u1', { choice: [0] })
      render()
      expect(component.store.revealed()).toBe(false)
      expect(all('.li-rg-card--correct').map(item => item.getAttribute('data-group-id'))).toEqual(['o2'])

      await selectRow(2)
      await click('.li-deck-primary')
      fake.submitAnswer('u1', { choice: [0] })
      render()
      expect(cardSummary()).toEqual(['o1:1:u1', 'o2:0:'])
      expect(all('.li-rg-card--correct')).toEqual([])
    })

    it('shows a live graded multiple choice as Correct / Incorrect from the first answer, before any reveal, and keeps it when results are hidden', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      await click('.li-deck-next')
      await click('.li-deck-primary')
      await click('.li-deck-show-toggle')
      fake.submitAnswer('u1', { choice: [0, 2] })
      fake.submitAnswer('u2', { choice: [0] })
      fake.submitAnswer('u3', { choice: [1, 2] })
      render()
      expect(component.store.revealed()).toBe(false)
      expect(text('.li-rg-key')).toBe('Correct answer: A + C')
      expect(cards().map(item => item.getAttribute('data-group-id'))).toEqual(['correct', 'incorrect'])
      expect(cardRows('correct')).toEqual(['u1'])
      // a missing correct option (A only) and a wrong one (B, C) are both incorrect
      expect(cardRows('incorrect')).toEqual(['u3', 'u2'])
      expect(text('.li-rg-text', card('correct'))).toBe('Correct · 1')
      expect(text('.li-rg-text', card('incorrect'))).toBe('Incorrect · 2')
      // each name with the options chosen
      expect(text('.li-rg-names', card('correct'))).toBe('Anita Sharma (A, C)')
      expect(text('.li-rg-names', card('incorrect'))).toBe('Priya Nair (B, C), Rahul Verma (A)')
      expect(element.querySelector('.li-rg-verdict, .li-person-time')).toBeNull()

      await click('.li-deck-primary')
      await click('.li-deck-reveal')
      expect(cards().map(item => item.getAttribute('data-group-id'))).toEqual(['correct', 'incorrect'])
      expect(button('.li-deck-show-toggle').disabled).toBe(true)
      expect(text('.li-rg-key')).toBe('Correct answer: A + C')
      expect(cardRows('correct')).toEqual(['u1'])
      expect(cardRows('incorrect')).toEqual(['u3', 'u2'])
    })

    /** ANSWER_RECEIVED for the live push as the server sends it, with fields the fake never produces */
    function received(person: any): void {
      fake.emit({
        event: 'ANSWER_RECEIVED',
        data: { pushId: component.store.push()!.pushId, answeredOn: Date.now(), ...person },
      })
    }

    it('derives the verdict from choice vs the key when isCorrect is null or missing, live', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      await click('.li-deck-next')
      await click('.li-deck-primary')
      // Q2 key: A + C (o1, o3)
      received({ userId: 'u1', name: 'Asha Rao', choice: ['o1', 'o3'], isCorrect: null })
      received({ userId: 'u2', name: 'Rahul Verma', choice: ['o1'] })
      received({ userId: 'u3', name: 'Priya Nair', choice: ['o3', 'o1'], isCorrect: null })
      received({ userId: 'u4', name: 'Kiran Rao', choice: ['o1', 'o2', 'o3'], isCorrect: null })
      render()
      expect(text('.li-rg-key')).toBe('Correct answer: A + C')
      // matching sets (in any order) → Correct; a subset or a superset → Incorrect
      expect(cardRows('correct')).toEqual(['u3', 'u1'])
      expect(cardRows('incorrect')).toEqual(['u4', 'u2'])
      expect(text('.li-rg-names', card('correct'))).toBe('Priya Nair (A, C), Asha Rao (A, C)')
      expect(text('.li-rg-names', card('incorrect'))).toBe('Kiran Rao (A, B, C), Rahul Verma (A)')
      expect(text('.li-rg-text', card('correct'))).toBe('Correct · 2')
      expect(text('.li-rg-text', card('incorrect'))).toBe('Incorrect · 2')
    })

    it('leaves a row with no choice and no server verdict off the Correct / Incorrect groups, but counts it', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      await click('.li-deck-next')
      await click('.li-deck-primary')
      await click('.li-deck-show-toggle')
      received({ userId: 'u1', name: 'Asha Rao', choice: ['o1', 'o3'], isCorrect: null })
      received({ userId: 'u2', name: 'Rahul Verma' })
      received({ userId: 'u3', name: 'Priya Nair', choice: [], isCorrect: null })
      render()
      await click('.li-deck-primary')
      await click('.li-deck-reveal')
      expect(text('.li-rg-key')).toBe('Correct answer: A + C')
      expect(cardRows('correct')).toEqual(['u1'])
      expect(cardRows('incorrect')).toEqual([])
      expect(text('.li-rg-text', card('incorrect'))).toBe('Incorrect · 0')
      expect(text('.li-deck-responded-count')).toBe('3 people responded')
    })

    it('keeps option cards for a revealed single choice question', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      await click('.li-deck-primary')
      await click('.li-deck-show-toggle')
      fake.submitAnswer('u1', { choice: [1] })
      fake.submitAnswer('u2', { choice: [0] })
      render()
      await click('.li-deck-primary')
      await click('.li-deck-reveal')
      expect(component.store.revealed()).toBe(true)
      expect(element.querySelector('.li-rg-key')).toBeNull()
      expect(cardSummary()).toEqual(['o1:1:u2', 'o2:1:u1', 'o3:0:'])
    })

    it('shows Correct / Incorrect for a completed multiple choice question from its summary', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      await click('.li-deck-next')
      await click('.li-deck-primary')
      fake.submitAnswer('u1', { choice: [0, 2] })
      fake.submitAnswer('u2', { choice: [1] })
      render()
      // question 1 (graded) goes live and is revealed: question 2 is now completed
      await click('.li-deck-prev')
      await click('.li-deck-primary')
      await click('.li-deck-primary')
      await click('.li-deck-reveal')
      expect(component.store.revealed()).toBe(true)
      await click('.li-deck-next')
      expect(text('.li-deck-chip')).toBe('Question 2 of 5')
      expect(text('.li-rg-key')).toBe('Correct answer: A + C')
      expect(cardSummary()).toEqual(['correct::u1', 'incorrect::u2'])
      expect(text('.li-rg-text', card('correct'))).toBe('Correct · 1')
      expect(text('.li-rg-text', card('incorrect'))).toBe('Incorrect · 1')
      expect(text('.li-rg-names', card('correct'))).toBe('Anita Sharma (A, C)')
      expect(text('.li-rg-names', card('incorrect'))).toBe('Rahul Verma (B)')
    })

    it('ignores an unknown option id for the cards but still counts the person as responded', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      await click('.li-deck-primary')
      fake.submitAnswer('u1', { choice: [1] })
      received({ userId: 'u9', name: 'Ravi Kumar', choice: ['o9'], isCorrect: false })
      render()
      expect(cardSummary()).toEqual(['o1:0:', 'o2:1:u1', 'o3:0:'])
      expect(element.querySelector('.li-deck-respondent-groups [data-user-id="u9"]')).toBeNull()
      expect(text('.li-deck-responded-count')).toBe('2 people responded')
    })

    it('lists a word cloud respondent without words by name only: no time, no avatar', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      await selectRow(3)
      await click('.li-deck-primary')
      received({ userId: 'u1', name: 'Asha Rao' })
      render()
      const lines = all('.li-deck-word-line')
      expect(lines.map(item => item.getAttribute('data-user-id'))).toEqual(['u1'])
      expect(text('.li-deck-word-name', lines[0])).toBe('Asha Rao')
      expect(lines[0].textContent!.trim()).toBe('Asha Rao')
      expect(element.querySelector('.li-deck-respondent, .li-person-time, .li-person-avatar, sb-uic-li-person-row')).toBeNull()
    })

    it('lists word cloud respondents as "Name: words", newest first', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      await selectRow(3)
      await click('.li-deck-primary')
      fake.submitAnswer('u1', { words: ['Agile', 'lean'] })
      fake.submitAnswer('u3', { words: ['scrum'] })
      render()
      expect(element.querySelector('.li-deck-respondent-groups')).toBeNull()
      const lines = all('.li-deck-word-line')
      expect(lines.map(item => item.getAttribute('data-user-id'))).toEqual(['u3', 'u1'])
      expect(lines.map(item => item.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['Priya Nair: scrum', 'Anita Sharma: Agile, lean'])
      expect(element.querySelector('.li-person-time, .li-person-avatar')).toBeNull()
    })

    it('keeps the plain newest-first list for an open-ended question', async () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      await selectRow(4)
      await click('.li-deck-primary')
      fake.submitAnswer('u1', { text: 'One' })
      fake.submitAnswer('u3', { text: 'Two' })
      render()
      const rows = all('.li-deck-respondent')
      expect(rows.map(item => item.getAttribute('data-user-id'))).toEqual(['u3', 'u1'])
      expect(text('.li-person-name', rows[0])).toBe('Priya Nair')
      expect(element.querySelector('.li-deck-word-line')).toBeNull()
    })

    it('shows only the responded count without respondents', async () => {
      setup()
      await click('.li-deck-primary')
      fake.submitAnswer('u1', { choice: [0] })
      render()
      expect(element.querySelector('.li-deck-respondents')).toBeNull()
      expect(element.querySelector('.li-deck-respondent-groups')).toBeNull()
      expect(text('.li-deck-responded-count')).toBe('1 person responded')
    })
  })

  describe('reconnect mid-question', () => {
    it('rebuilds the card, moves the cursor to the live question and keeps the chips', async () => {
      jest.useFakeTimers()
      setup({ latencyMs: 5 })
      jest.advanceTimersByTime(5)
      render()
      primary().click()
      jest.advanceTimersByTime(5)
      await settle()
      await click('.li-deck-next')
      primary().click()
      jest.advanceTimersByTime(5)
      await settle()
      fake.submitAnswer('u1', { choice: [0] })
      await click('.li-deck-prev')
      expect(text('.li-deck-chip')).toBe('Question 1 of 5')

      fake.simulateClose(1006)
      render()
      expect(text('sb-uic-li-banner')).toContain('Reconnecting…')
      jest.advanceTimersByTime(10)
      render()
      expect(fake.passCount).toBe(2)
      expect(text('.li-deck-chip')).toBe('Question 2 of 5')
      expect(chips()).toEqual(['Completed', 'Currently Showing', '', '', ''])
      expect(text('.li-live-responded')).toBe('1 responded')
      expect(text('.li-deck-primary')).toBe('Stop')
    })

    it('takes the completed chips from pushes[] with questionProgress (B14), after a fresh page load', () => {
      setup({ features: ALL_FEATURES }, { features: ALL_FEATURES })
      fake.emit({
        event: 'SESSION_STATE',
        data: {
          status: 'LIVE', connected: 3, participants: [],
          currentPush: {
            pushId: 'p3', questionId: 'Q3', questionIndex: 2, type: 'SINGLE', text: 'How do you feel?', options: ['Good', 'Meh'],
            answersOpen: true, endsAt: null, answered: 2, results: { total: 2, counts: [2, 0] },
          },
          pushes: [{ pushId: 'p1', questionIndex: 0, total: 3 }, { pushId: 'p2', questionIndex: 1, total: 2 }],
        },
      })
      render()
      expect(text('.li-deck-chip')).toBe('Question 3 of 5')
      expect(chips()).toEqual(['Completed', 'Completed', 'Currently Showing', '', ''])
      expect(barValues()).toEqual(['100%(2)', '0%(0)'])
      expect(text('.li-deck-card .li-countdown-text')).toBe('No time limit')
    })

    function emitOpenPush(endsAt: number | null): void {
      fake.emit({
        event: 'SESSION_STATE',
        data: {
          status: 'LIVE', connected: 3, participants: [],
          currentPush: {
            pushId: 'p1', questionId: 'Q1', questionIndex: 0, type: 'SINGLE', text: 'How do you feel?', options: ['Good', 'Meh'],
            answersOpen: true, endsAt, answered: 0, results: { total: 0, counts: [0, 0] },
          },
        },
      })
      render()
    }

    it('turns the Timer switch on after a refresh during a timed push, and sends nothing', () => {
      setup()
      const before = fake.sent.length
      emitOpenPush(Date.now() + 60000)
      expect(button('.li-switch[aria-label="Timer"]').getAttribute('aria-checked')).toBe('true')
      expect(fake.sent.length).toBe(before)
    })

    it('leaves the Timer switch off after a refresh during an untimed push', () => {
      setup()
      emitOpenPush(null)
      expect(button('.li-switch[aria-label="Timer"]').getAttribute('aria-checked')).toBe('false')
    })
  })

  it('runs Q1 → Q5 and closes, with simulated answers (frames 2–9)', async () => {
    jest.useFakeTimers()
    setup({ status: 'WAITING', simulateAnswers: { everyMs: 100 }, coordinatorEvents: true, features: ALL_FEATURES },
      { features: ALL_FEATURES })
    expect(element.querySelector('.li-deck-banner--waiting')).toBeTruthy()

    // launch from the lobby, come back to the deck
    component.selectTab('lobby')
    render()
    ;(element.querySelector('.li-qr-cta') as HTMLButtonElement).click()
    await settle()
    component.selectTab('deck')
    render()
    expect(element.querySelector('.li-deck-banner--waiting')).toBeNull()

    for (let index = 0; index < QUESTIONS.length; index += 1) {
      expect(text('.li-deck-chip')).toBe(`Question ${index + 1} of 5`)
      primary().click()
      await settle()
      expect(chips()[index]).toBe('Currently Showing')
      jest.advanceTimersByTime(350)
      render()
      expect(text('.li-live-responded')).toBe('3 responded')
      if (QUESTIONS[index].mode === 'GRADED') {
        primary().click()
        await settle()
        button('.li-deck-reveal').click()
        await settle()
        expect(element.querySelector('.li-deck-card .li-bar--correct')).toBeTruthy()
      }
      if (index < QUESTIONS.length - 1) {
        button('.li-deck-next').click()
        render()
      }
    }
    expect(all('.li-deck-card .li-answer').length).toBe(3)
    expect(chips()).toEqual(['Completed', 'Completed', 'Completed', 'Completed', 'Currently Showing'])

    button('.li-deck-close').click()
    await settle()
    expect(text('.li-deck-banner--closed .li-banner-text')).toBe('Session closed - Responses are no longer being collected.')
    expect(chips()).toEqual(['Completed', 'Completed', 'Completed', 'Completed', 'Completed'])

    // a completed question shows its last results, read-only
    await selectRow(0)
    expect(text('.li-live-responded')).toBe('3 responded')
    expect(element.querySelector('.li-deck-card .li-bar--correct')!.getAttribute('data-option-id')).toBe('o2')
  })
})
