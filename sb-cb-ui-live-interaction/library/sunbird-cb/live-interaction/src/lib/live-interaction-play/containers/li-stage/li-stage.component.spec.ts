import { ComponentFixture, TestBed } from '@angular/core/testing'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { of, throwError } from 'rxjs'
import { ConfigurationsService, EventService } from '@sunbird-cb/utils-v2'
import { LiveInteractionPlayModule } from '../../live-interaction-play.module'
import { LiQuestion } from '../../models/li-question.model'
import { LiContext, LiOpenCoordinator, LiPerson } from '../../models/li-play.model'
import { FakeRtsConnection, FakeRtsOptions } from '../../services/fake-rts-connection'
import { liPushQuestionBody } from '../../services/rts-adapter'
import { LI_PLAY_HOST, LI_RTS_CONNECTION_FACTORY, LiPlayHost } from '../../tokens/li-play.tokens'
import { LI_STAGE_MAX_TEXT_ANSWERS, LiStageComponent } from './li-stage.component'

/** BroadcastChannel in one test: a post reaches every other open channel of the same name, as a copy */
class StubChannel {
  static all: StubChannel[] = []
  onmessage: ((event: { data: any }) => void) | null = null
  closed = false

  constructor(readonly name: string) {
    StubChannel.all.push(this)
  }

  postMessage(message: any): void {
    const data = JSON.parse(JSON.stringify(message))
    StubChannel.all
      .filter(channel => channel !== this && !channel.closed && channel.name === this.name)
      .forEach(channel => channel.onmessage && channel.onmessage({ data }))
  }

  close(): void {
    this.closed = true
  }
}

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

const PEOPLE: LiPerson[] = ['Anita Sharma', 'Rahul Verma', 'Priya Nair']
  .map((name, index) => ({ userId: `u${index + 1}`, name, connected: true }))

/** the push as a coordinator socket gets it (QUESTION_PUSHED, B5) */
function pushedFrame(index: number, pushId: string, timerSec: number | null = 30): any {
  const body = liPushQuestionBody(QUESTIONS[index], index, timerSec)
  return {
    event: 'QUESTION_PUSHED',
    data: {
      pushId, questionId: body.questionId, ...body.question, answersOpen: true,
      endsAt: timerSec ? Date.now() + timerSec * 1000 : null,
    },
  }
}

describe('LiStageComponent', () => {
  const originalChannel = (globalThis as any).BroadcastChannel
  let fixture: ComponentFixture<LiStageComponent>
  let component: LiStageComponent
  let element: HTMLElement
  let fake: FakeRtsConnection
  let host: LiPlayHost

  interface SetupOptions {
    fake?: FakeRtsOptions
    connection?: FakeRtsConnection
    showQr?: boolean
    qrUrl?: string
    /** what the host's validate returns; default a pass with the 6-digit code */
    join?: jest.Mock
    questions?: LiQuestion[]
    getRtsCode?: jest.Mock
    userProfile?: any
  }

  function setup(options: SetupOptions = {}): void {
    fake = options.connection || new FakeRtsConnection({
      status: 'LIVE', participants: PEOPLE.map(person => ({ ...person })), ...(options.fake || {}),
    })
    host = {
      getQuestionGroup: jest.fn(() => of({
        groupId: 'group-1', title: 'Design Understanding', createdOn: '2024-11-09T10:00:00Z',
        questions: options.questions || QUESTIONS,
      })),
      getRtsCode: options.getRtsCode || jest.fn(() => of('ABC123')),
      join: options.join || jest.fn(() => of({ pass: 'p', role: 'COORDINATOR' as const, rtsCode: '482761' })),
      getQrImageUrl: jest.fn(() => of(options.qrUrl !== undefined ? options.qrUrl : 'qr.png')),
    }
    TestBed.configureTestingModule({
      imports: [LiveInteractionPlayModule, NoopAnimationsModule],
      providers: [
        { provide: LI_PLAY_HOST, useValue: host },
        { provide: LI_RTS_CONNECTION_FACTORY, useValue: () => fake },
        { provide: EventService, useValue: { raiseInteractTelemetry: jest.fn() } },
        { provide: ConfigurationsService, useValue: { userProfile: options.userProfile || null } },
      ],
    })
    fixture = TestBed.createComponent(LiStageComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('context', context)
    if (options.showQr) {
      fixture.componentRef.setInput('showQr', true)
    }
    fixture.detectChanges()
    element = fixture.nativeElement
  }

  function render(): void {
    fixture.detectChanges()
  }

  async function settle(): Promise<void> {
    for (let i = 0; i < 5; i += 1) {
      await Promise.resolve()
    }
    render()
  }

  function emit(frame: any): void {
    fake.emit(frame)
    render()
  }

  function text(selector: string, root: ParentNode = element): string {
    const found = root.querySelector(selector)
    return found ? (found.textContent || '').replace(/\s+/g, ' ').trim() : ''
  }

  function all(selector: string): HTMLElement[] {
    return Array.from(element.querySelectorAll(selector)) as HTMLElement[]
  }

  function screen(): string | null {
    const section = element.querySelector('.li-stage-screen')
    return section ? section.getAttribute('data-screen') : null
  }

  function barValues(): string[] {
    return all('.li-stage-live .li-bar-value').map(value => value.textContent!.replace(/\s+/g, ''))
  }

  /** the coordinator tab's end of LiStageChannel */
  function coordinatorTab(type: 'SHOW_QR' | 'SHOW_LIVE'): void {
    const channel = new StubChannel('li-ABC123')
    channel.postMessage({ type, rtsCode: 'ABC123' })
    channel.close()
    render()
  }

  /** no learner name anywhere on the page (R3) */
  function expectNoNames(): void {
    const page = element.textContent || ''
    PEOPLE.forEach(person => expect(page).not.toContain(person.name))
    expect(element.querySelector('sb-uic-li-person-row')).toBeNull()
    // open-ended cards read Anonymous
    all('.li-answer-name').forEach(name => expect(name.textContent!.trim()).toBe('Anonymous'))
  }

  beforeEach(() => {
    StubChannel.all = []
    ;(globalThis as any).BroadcastChannel = StubChannel
  })

  afterEach(() => {
    if (fixture) {
      fixture.destroy()
    }
    ;(globalThis as any).BroadcastChannel = originalChannel
  })

  describe('before launch', () => {
    it('shows the Waiting screen over a blurred QR, the header title and meta, and no card', () => {
      setup({ fake: { status: 'WAITING' } })
      expect(screen()).toBe('waiting')
      expect(text('.li-qr-message')).toBe('Waiting for the coordinator to launch')
      expect(element.querySelector('.li-qr-card--blurred')).toBeTruthy()
      expect(element.querySelector('.li-qr-code')).toBeNull()
      expect(element.querySelector('.li-qr-cta')).toBeNull()
      expect(element.querySelector('.li-qr-stage-btn')).toBeNull()
      expect(text('.li-header-title')).toBe('Design Understanding')
      expect(text('.li-header-meta')).toBe('5 Questions · Created On Nov 09, 2024')
      expect(element.querySelector('.li-header-back')).toBeNull()
      expect(element.querySelector('.li-tabs')).toBeNull()
      expect(element.querySelector('sb-uic-li-live-results-card')).toBeNull()
    })

    it('marks Stage View in the switch; its Coordinator side asks the host for the coordinator tab', () => {
      setup({ fake: { status: 'WAITING' } })
      const opened: LiOpenCoordinator[] = []
      component.openCoordinator.subscribe((event: LiOpenCoordinator) => opened.push(event))
      const options = all('.li-view-option')
      expect(options[1].classList).toContain('active')
      options[1].click()
      expect(opened).toEqual([])
      options[0].click()
      expect(opened).toEqual([{ rtsCode: 'ABC123' }])
    })
  })

  describe('launched, nothing pushed', () => {
    it('shows the sharp QR, the join code, "N joined" and "Waiting to start"', () => {
      setup({ fake: { status: 'WAITING' } })
      emit({ event: 'SESSION_STARTED', data: { status: 'LIVE' } })
      expect(screen()).toBe('qr')
      expect(element.querySelector('.li-qr-card--blurred')).toBeNull()
      expect((element.querySelector('.li-qr-image') as HTMLImageElement).getAttribute('src')).toBe('qr.png')
      expect(text('.li-qr-code-value')).toBe('482761')
      expect(text('.li-qr-code-label')).toBe('Join code')
      expect(text('.li-stage-joined-text')).toBe('3 joined')
      expect(text('.li-stage-waiting-start')).toBe('Waiting to start')
      emit({ event: 'PARTICIPANT_JOINED', data: { userId: 'u4', name: 'Arjun Mehta', connected: 4 } })
      expect(text('.li-stage-joined-text')).toBe('4 joined')
      expectNoNames()
      expect(text('.li-stage')).not.toContain('Arjun Mehta')
    })

    it('shows the code alone without a QR image', () => {
      setup({ qrUrl: '' })
      expect(screen()).toBe('qr')
      expect(element.querySelector('sb-uic-li-qr-panel')).toBeNull()
      expect(text('.li-stage-code-value')).toBe('482761')
      expect(text('.li-stage-code-label')).toBe('Join code')
    })

    it('validates as the stage (JOIN, STAGE) and opens the socket with that pass', () => {
      setup()
      expect(host.join).toHaveBeenCalledTimes(1)
      expect(host.join).toHaveBeenCalledWith('ABC123', { role: 'COORDINATOR', view: 'STAGE' })
      expect(fake.rtsCode).toBe('ABC123')
      expect(fake.connectJoin).toEqual({ pass: 'p', role: 'COORDINATOR', rtsCode: '482761' })
    })

    it('shows the QR image validate returns, without asking the host for one', () => {
      setup({ join: jest.fn(() => of({ pass: 'p', role: 'COORDINATOR', rtsCode: '482761', qrImage: 'data:image/png;base64,QR' })) })
      expect((element.querySelector('.li-qr-image') as HTMLImageElement).getAttribute('src')).toBe('data:image/png;base64,QR')
      expect(text('.li-qr-code-value')).toBe('482761')
      expect(host.getQrImageUrl).not.toHaveBeenCalled()
    })

    it('never shows the room key as the join code', () => {
      const roomKey = 'program/do_program/batch/batch-1/session/session-1/groups/group-1'
      setup({ getRtsCode: jest.fn(() => of(roomKey)), qrUrl: '', join: jest.fn(() => of({ pass: 'p', role: 'COORDINATOR' })) })
      expect(screen()).toBe('qr')
      expect(text('.li-stage')).not.toContain(roomKey)
      expect(element.querySelector('.li-stage-code')).toBeNull()
    })

    it('opened before Launch, reads the code once the room goes live', () => {
      const join = jest.fn()
        .mockReturnValueOnce(of({ pass: 'p', role: 'COORDINATOR' }))
        .mockReturnValue(of({ pass: 'q', role: 'COORDINATOR', rtsCode: '482761', qrImage: 'data:qr' }))
      setup({ fake: { status: 'WAITING' }, join })
      expect(screen()).toBe('waiting')
      expect(join).toHaveBeenCalledTimes(1)
      emit({ event: 'SESSION_STARTED', data: { status: 'LIVE' } })
      expect(join).toHaveBeenCalledTimes(2)
      expect(text('.li-qr-code-value')).toBe('482761')
      expect((element.querySelector('.li-qr-image') as HTMLImageElement).getAttribute('src')).toBe('data:qr')
      emit({ event: 'PARTICIPANT_JOINED', data: { userId: 'u4', name: 'Arjun Mehta', connected: 4 } })
      expect(join).toHaveBeenCalledTimes(2)
    })

    it('connects without a pass when the stage\'s validate fails, so the socket validates and retries itself', () => {
      setup({ join: jest.fn(() => throwError(() => new Error('down'))) })
      expect(fake.rtsCode).toBe('ABC123')
      expect(fake.connectJoin).toBeNull()
    })
  })

  describe('question live', () => {
    it('shows the large live card for the live question: text, bars, countdown, "N responded", no names', () => {
      setup()
      emit(pushedFrame(0, 'p1', 30))
      expect(screen()).toBe('live')
      expect(element.querySelector('.li-live-card--large')).toBeTruthy()
      expect(element.querySelector('.li-qcard--large')).toBeTruthy()
      expect(element.querySelector('.li-live-hint')).toBeNull()
      expect(text('.li-qcard-text')).toBe('Which is first?')
      expect(element.querySelector('.li-qcard-text b')).toBeTruthy()
      expect(text('.li-qbadge')).toBe('Q1')
      // QUESTION_PUSHED has endsAt, not the timer's length: the countdown shows it
      expect(text('.li-qcard-meta')).toBe('Single choice · graded · 0 answered')
      expect(text('.li-countdown-text')).toBe('0:30')
      expect(text('.li-live-status')).toBe('Live')
      expect(all('.li-bar').map(bar => bar.getAttribute('data-option-id'))).toEqual(['o1', 'o2', 'o3'])

      emit({ event: 'LIVE_STATS', data: { pushId: 'p1', connected: 3, answered: 2 } })
      emit({ event: 'LIVE_RESULTS', data: { pushId: 'p1', total: 2, counts: [0, 2, 0] } })
      emit({ event: 'ANSWER_RECEIVED', data: { pushId: 'p1', userId: 'u1', name: 'Anita Sharma', answeredAt: Date.now() } })
      expect(text('.li-live-responded')).toBe('2 responded')
      expect(text('.li-live-footer-text')).toBe('3 learners joined · 2 responses received')
      expect(element.querySelector('.li-bar--leader')!.getAttribute('data-option-id')).toBe('o2')
      expect(all('.li-bar--other').length).toBe(2)
      expectNoNames()
    })

    it('takes the question from the push when the form does not have it', () => {
      setup({ questions: [] })
      emit({
        event: 'QUESTION_PUSHED',
        data: { pushId: 'p9', questionId: 'Q3', type: 'SINGLE', text: 'From the push', options: ['Yes', 'No'], answersOpen: true },
      })
      expect(screen()).toBe('live')
      expect(text('.li-qcard-text')).toBe('From the push')
      expect(text('.li-qbadge')).toBe('Q3')
      expect(all('.li-bar').length).toBe(2)
      expect(text('.li-countdown-text')).toBe('No time limit')
    })

    it('shows open-ended answers as cards without names, as text', () => {
      setup()
      emit(pushedFrame(4, 'p5', null))
      emit({
        event: 'LIVE_TEXT_ANSWERS',
        data: { pushId: 'p5', items: [{ name: 'Anita Sharma', text: 'Use <b>examples</b>', answeredAt: Date.now() }] },
      })
      expect(screen()).toBe('live')
      expect(all('.li-answer').length).toBe(1)
      expect(text('.li-answer-text')).toBe('Use <b>examples</b>')
      expect(element.querySelector('.li-answer-text b')).toBeNull()
      expect(text('.li-answer-time')).toBe('00:00 ago')
      expect(text('.li-answer-name')).toBe('Anonymous')
      expectNoNames()
    })

    it(`shows only the newest ${LI_STAGE_MAX_TEXT_ANSWERS} open-ended answers, newest first`, () => {
      setup()
      emit(pushedFrame(4, 'p5', null))
      const items = Array.from({ length: 15 }, (_item, at) => ({ text: `Answer ${at + 1}`, answeredAt: Date.now() }))
      emit({ event: 'LIVE_TEXT_ANSWERS', data: { pushId: 'p5', items } })
      const texts = all('.li-answer-text').map(item => item.textContent!.trim())
      expect(texts.length).toBe(12)
      expect(texts[0]).toBe('Answer 15')
      expect(texts[11]).toBe('Answer 4')
      // the counts still cover every answer
      emit({ event: 'LIVE_STATS', data: { pushId: 'p5', connected: 3, answered: 15 } })
      expect(text('.li-live-responded')).toBe('15 responded')
    })

    it('refreshes "00:12 ago" on the open-ended cards every second', () => {
      jest.useFakeTimers()
      try {
        setup()
        emit(pushedFrame(4, 'p5', null))
        emit({ event: 'LIVE_TEXT_ANSWERS', data: { pushId: 'p5', items: [{ text: 'Hi', answeredAt: Date.now() }] } })
        expect(text('.li-answer-time')).toBe('00:00 ago')
        jest.advanceTimersByTime(5000)
        render()
        expect(text('.li-answer-time')).toBe('00:05 ago')
      } finally {
        fixture.destroy()
        jest.useRealTimers()
      }
    })

    it('stops the countdown and reads Results closed when answers close; reveal turns the correct bar green', () => {
      setup()
      emit(pushedFrame(0, 'p1', 30))
      emit({ event: 'ANSWERS_STOPPED', data: { pushId: 'p1', reason: 'COORDINATOR' } })
      expect(text('.li-live-closed')).toBe('Results closed')
      expect(element.querySelector('.li-countdown--closed')).toBeTruthy()
      expect(text('.li-live-status')).toBe('Closed')

      emit({ event: 'ANSWER_REVEALED', data: { pushId: 'p1', correct: [1] } })
      expect(element.querySelector('.li-bar--correct')!.getAttribute('data-option-id')).toBe('o2')
      expect(all('.li-bar--leader, .li-bar--other, .li-bar--empty').map(bar => bar.getAttribute('data-option-id'))).toEqual(['o1', 'o3'])
    })
  })

  describe('Display QR in Stage View', () => {
    it('shows the QR on SHOW_QR until the next question is pushed', () => {
      setup()
      emit(pushedFrame(0, 'p1'))
      expect(screen()).toBe('live')
      coordinatorTab('SHOW_QR')
      expect(screen()).toBe('qr')
      expect(text('.li-qr-code-value')).toBe('482761')
      // the same question carries on: still the QR
      emit({ event: 'LIVE_RESULTS', data: { pushId: 'p1', total: 1, counts: [1, 0, 0] } })
      emit({ event: 'ANSWERS_STOPPED', data: { pushId: 'p1' } })
      expect(screen()).toBe('qr')
      // a new push returns to Live by itself
      emit(pushedFrame(1, 'p2'))
      expect(screen()).toBe('live')
      expect(text('.li-qcard-text')).toBe('Pick all that apply')
    })

    it('returns to Live at once on SHOW_LIVE, and ignores another room\'s commands', () => {
      setup()
      emit(pushedFrame(0, 'p1'))
      const other = new StubChannel('li-ABC123')
      other.postMessage({ type: 'SHOW_QR', rtsCode: 'OTHER1' })
      render()
      expect(screen()).toBe('live')
      coordinatorTab('SHOW_QR')
      expect(screen()).toBe('qr')
      coordinatorTab('SHOW_LIVE')
      expect(screen()).toBe('live')
    })

    it('shows the QR before the first push, then the first question', () => {
      setup()
      coordinatorTab('SHOW_QR')
      expect(screen()).toBe('qr')
      emit(pushedFrame(0, 'p1'))
      expect(screen()).toBe('live')
    })

    it('starts on the QR when opened with ?show=qr, and keeps it for the question already live', () => {
      const channel = 'li-demo-ABC123'
      const room = new FakeRtsConnection({
        status: 'LIVE', coordinatorEvents: true, participants: PEOPLE.map(person => ({ ...person })),
        mirror: { channel, role: 'source' },
      })
      room.connect('ABC123')
      room.request('PUSH_QUESTION', liPushQuestionBody(QUESTIONS[0], 0, 30))
      setup({ connection: new FakeRtsConnection({ mirror: { channel, role: 'follower' } }), showQr: true })
      expect(component.store.push()!.pushId).toBe('push-1')
      expect(screen()).toBe('qr')
      room.request('PUSH_QUESTION', liPushQuestionBody(QUESTIONS[1], 1, 30))
      render()
      expect(screen()).toBe('live')
      expect(text('.li-qcard-text')).toBe('Pick all that apply')
      room.close()
    })
  })

  describe('ended', () => {
    it('shows the end screen: thank you, the title, the questions run and the learners who joined', () => {
      setup()
      emit(pushedFrame(0, 'p1'))
      emit(pushedFrame(1, 'p2'))
      emit({ event: 'PARTICIPANT_JOINED', data: { userId: 'u4', name: 'Arjun Mehta', connected: 4 } })
      emit({ event: 'PARTICIPANT_LEFT', data: { userId: 'u4', connected: 3 } })
      emit({ event: 'SESSION_ENDED', data: { reason: 'COORDINATOR_ENDED' } })
      expect(screen()).toBe('end')
      expect(text('.li-stage-end-title')).toBe('Thank you for taking part')
      expect(text('.li-stage-end-form')).toBe('Design Understanding')
      expect(text('.li-stage-end-questions')).toBe('2 questions run')
      expect(text('.li-stage-end-learners')).toBe('4 learners joined')
      expect(element.querySelector('sb-uic-li-live-results-card')).toBeNull()
      expectNoNames()
      expect(text('.li-stage')).not.toContain('Arjun Mehta')
    })

    it('hides the Coordinator | Stage View switch once ended', () => {
      setup()
      emit(pushedFrame(0, 'p1'))
      expect(element.querySelector('.li-view-switch')).toBeTruthy()
      emit({ event: 'SESSION_ENDED', data: {} })
      expect(element.querySelector('.li-view-switch')).toBeNull()
    })

    it('says the offline session has ended', () => {
      setup()
      emit(pushedFrame(0, 'p1'))
      emit({ event: 'SESSION_ENDED', data: {} })
      expect(text('.li-stage-end-note')).toBe('This offline session has ended.')
      expect(text('.li-stage-end-questions')).toBe('1 question run')
    })

    it('shows no counts when this tab saw nothing run', () => {
      setup({ fake: { participants: [] } })
      emit({ event: 'SESSION_ENDED', data: {} })
      expect(text('.li-stage-end-note')).toBe('This offline session has ended.')
      expect(element.querySelector('.li-stage-end-stats')).toBeNull()
    })

    it('opened after the run ended (validate said RTS_RUN_ENDED): the end screen, no Reconnecting banner, no Retry', () => {
      setup({ fake: { participants: [] } })
      fake.simulateRunEnded()
      render()
      expect(screen()).toBe('end')
      expect(text('.li-stage-end-note')).toBe('This offline session has ended.')
      expect(element.querySelector('.li-stage-banner')).toBeNull()
    })
  })

  describe('following the coordinator (the server sends QUESTION_PUSHED to learners only)', () => {
    it('shows the next question at once: reconnects when the room moved on, without a banner', () => {
      setup()
      const retry = jest.spyOn(fake, 'retry')
      // the coordinator pushes: the stage socket gets no QUESTION_PUSHED
      fake.drive('PUSH_QUESTION', liPushQuestionBody(QUESTIONS[0], 0, 30))
      render()
      expect(screen()).toBe('qr')
      // a learner answers: LIVE_STATS for a push the stage does not have
      fake.submitAnswer('u1', { choice: [1] })
      render()
      expect(retry).toHaveBeenCalledTimes(1)
      expect(screen()).toBe('live')
      expect(text('.li-qcard-text')).toBe('Which is first?')
      expect(element.querySelector('.li-stage-banner')).toBeNull()
      // the next question: the server closes the last one (NEXT_QUESTION), still no QUESTION_PUSHED
      fake.drive('PUSH_QUESTION', liPushQuestionBody(QUESTIONS[1], 1, 30))
      emit({ event: 'ANSWERS_STOPPED', data: { pushId: 'push-1', reason: 'NEXT_QUESTION' } })
      expect(retry).toHaveBeenCalledTimes(2)
      expect(text('.li-qcard-text')).toBe('Pick all that apply')
      expect(component.resyncing()).toBe(false)
      expect(element.querySelector('.li-stage-banner')).toBeNull()
    })

    it('does not reconnect for the live question\'s own frames or a stop by the coordinator', () => {
      setup()
      const retry = jest.spyOn(fake, 'retry')
      emit(pushedFrame(0, 'p1'))
      emit({ event: 'LIVE_STATS', data: { pushId: 'p1', connected: 3, answered: 1 } })
      emit({ event: 'LIVE_RESULTS', data: { pushId: 'p1', total: 1, counts: [0, 1, 0] } })
      emit({ event: 'ANSWERS_STOPPED', data: { pushId: 'p1', reason: 'COORDINATOR' } })
      emit({ event: 'ANSWER_REVEALED', data: { pushId: 'p1', correctOptionIds: ['o2'] } })
      expect(retry).not.toHaveBeenCalled()
      expect(text('.li-qcard-text')).toBe('Which is first?')
    })

    it('reconnects once for the same push, and not at all after the run ended', () => {
      setup()
      const retry = jest.spyOn(fake, 'retry')
      emit({ event: 'LIVE_STATS', data: { pushId: 'ghost', connected: 3, answered: 1 } })
      emit({ event: 'LIVE_STATS', data: { pushId: 'ghost', connected: 3, answered: 2 } })
      expect(retry).toHaveBeenCalledTimes(1)
      emit({ event: 'SESSION_ENDED', data: {} })
      expect(screen()).toBe('end')
      emit({ event: 'LIVE_STATS', data: { pushId: 'other', connected: 3, answered: 1 } })
      emit({ event: 'ANSWERS_STOPPED', data: { pushId: 'other', reason: 'NEXT_QUESTION' } })
      expect(retry).toHaveBeenCalledTimes(1)
    })

    it('a resync that fails shows the usual banner', () => {
      setup()
      const states = (fake as any).stateSubject
      // as the real connection does: connecting first, reconnecting when that attempt fails
      jest.spyOn(fake, 'retry').mockImplementation(() => states.next('connecting'))
      emit({ event: 'LIVE_STATS', data: { pushId: 'ghost', connected: 3, answered: 1 } })
      expect(component.resyncing()).toBe(true)
      expect(element.querySelector('.li-stage-banner')).toBeNull()
      states.next('reconnecting')
      render()
      expect(component.resyncing()).toBe(false)
      expect(text('.li-stage-banner')).toContain('Reconnecting')
    })
  })

  describe('connection', () => {
    function wait(ms: number): Promise<void> {
      return new Promise(resolve => setTimeout(resolve, ms))
    }

    it('shows Reconnecting… after a drop and rebuilds from SESSION_STATE', async () => {
      setup({ fake: { latencyMs: 10 } })
      await wait(20)
      render()
      fake.request('PUSH_QUESTION', liPushQuestionBody(QUESTIONS[0], 0, 30))
      await wait(20)
      render()
      expect(screen()).toBe('live')
      fake.simulateClose(1006)
      render()
      expect(text('.li-stage-banner .li-banner-text')).toBe('Reconnecting…')
      await wait(40)
      render()
      expect(element.querySelector('.li-stage-banner')).toBeNull()
      expect(fake.passCount).toBe(2)
      expect(screen()).toBe('live')
      expect(text('.li-qcard-text')).toBe('Which is first?')
    })

    it('offers Retry when the join code cannot be read, without the waiting caption, and starts on Retry', () => {
      const getRtsCode = jest.fn().mockReturnValueOnce(of('')).mockReturnValue(of('ABC123'))
      setup({ getRtsCode })
      expect(text('.li-stage-banner .li-banner-text')).toBe('Can\'t reach live service')
      expect(screen()).toBe('waiting')
      expect(element.querySelector('.li-qr-card--blurred')).toBeTruthy()
      expect(element.querySelector('.li-qr-message')).toBeNull()
      expect(fake.passCount).toBe(0)
      ;(element.querySelector('.li-stage-banner button') as HTMLButtonElement).click()
      render()
      expect(getRtsCode).toHaveBeenCalledTimes(2)
      expect(element.querySelector('.li-stage-banner')).toBeNull()
      expect(fake.rtsCode).toBe('ABC123')
      expect(fake.passCount).toBe(1)
      expect(screen()).toBe('qr')
    })

    it('offers Retry once it gives up, and reconnects on it', () => {
      setup()
      fake.simulateUnreachable()
      render()
      expect(text('.li-stage-banner .li-banner-text')).toBe('Can\'t reach live service')
      ;(element.querySelector('.li-stage-banner button') as HTMLButtonElement).click()
      render()
      expect(fake.passCount).toBe(2)
      expect(element.querySelector('.li-stage-banner')).toBeNull()
    })

    it('is read-only: it sends nothing and closes its socket without LEAVE', () => {
      setup()
      emit(pushedFrame(0, 'p1'))
      fixture.destroy()
      expect(fake.sent).toEqual([])
      expect(fake.state).toBe('closed')
      expect(StubChannel.all.find(channel => channel.name === 'li-ABC123')!.closed).toBe(true)
    })
  })

  describe('demo: linked to the coordinator tab', () => {
    it('follows the coordinator tab: Waiting, the QR on launch, then Q1 with answers coming in, no names', async () => {
      const channel = 'li-demo-ABC123'
      const room = new FakeRtsConnection({
        status: 'WAITING', coordinatorEvents: true, participants: PEOPLE.map(person => ({ ...person })),
        mirror: { channel, role: 'source' },
      })
      // the stage tab is open before the coordinator tab connects
      const follower = new FakeRtsConnection({ mirror: { channel, role: 'follower' }, autoJoin: true, simulateAnswers: true })
      setup({ connection: follower })
      expect(screen()).toBe('waiting')

      room.connect('ABC123')
      render()
      expect(screen()).toBe('waiting')

      await room.request('START_SESSION', {})
      render()
      expect(screen()).toBe('qr')
      expect(text('.li-stage-joined-text')).toBe('3 joined')

      await room.request('PUSH_QUESTION', liPushQuestionBody(QUESTIONS[0], 0, 30))
      render()
      expect(screen()).toBe('live')
      expect(text('.li-qcard-text')).toBe('Which is first?')

      room.submitAnswer('u1', { choice: [1] })
      room.submitAnswer('u2', { choice: [1] })
      room.submitAnswer('u3', { choice: [0] })
      render()
      expect(text('.li-live-responded')).toBe('3 responded')
      expect(barValues()).toEqual(['33%(1)', '67%(2)', '0%(0)'])
      expectNoNames()

      await room.request('END_SESSION', {})
      render()
      expect(screen()).toBe('end')
      expect(text('.li-stage-end-questions')).toBe('1 question run')
      expect(follower.sent).toEqual([])
      room.close()
    })
  })

  describe('telemetry and the current user', () => {
    function raiseMock(): jest.Mock {
      return (TestBed.inject(EventService) as any).raiseInteractTelemetry
    }

    it('raises only li-view-coordinator, once, from the Coordinator side of the switch', () => {
      setup()
      emit(pushedFrame(0, 'p1', 30))
      emit({ event: 'ANSWERS_STOPPED', data: { pushId: 'p1' } })
      const options = all('.li-view-option')
      options[1].click()
      expect(raiseMock()).not.toHaveBeenCalled()
      options[0].click()
      expect(raiseMock().mock.calls).toEqual([[
        { type: 'click', subType: 'header', id: 'li-view-coordinator' },
        { id: 'group-1', type: 'LiveInteraction', rollup: { l1: 'do_program', l2: 'batch-1', l3: 'session-1' } },
        { module: 'Live Interaction' },
      ]])
    })

    it('raises with the new object and rollup after a context change', () => {
      setup()
      fixture.componentRef.setInput('context', { ...context, sessionId: 'session-2', groupId: 'group-2' })
      render()
      all('.li-view-option')[0].click()
      expect(raiseMock()).toHaveBeenCalledTimes(1)
      expect(raiseMock().mock.calls[0][1]).toEqual(
        { id: 'group-2', type: 'LiveInteraction', rollup: { l1: 'do_program', l2: 'batch-1', l3: 'session-2' } })
    })

    it('drops the old context when the context becomes null', () => {
      setup()
      fixture.componentRef.setInput('context', null)
      render()
      component.onViewChange('coordinator')
      expect(raiseMock().mock.calls[0][1]).toEqual({ id: '', type: 'LiveInteraction', rollup: { l1: '', l2: '', l3: '' } })
    })

    it('still opens the coordinator when telemetry throws', () => {
      setup({ fake: { status: 'WAITING' } })
      raiseMock().mockImplementation(() => {
        throw new Error('telemetry down')
      })
      const opened: LiOpenCoordinator[] = []
      component.openCoordinator.subscribe((event: LiOpenCoordinator) => opened.push(event))
      all('.li-view-option')[0].click()
      expect(opened).toEqual([{ rtsCode: 'ABC123' }])
    })

    it('exposes currentUser: null without a profile', () => {
      setup()
      expect(component.currentUser()).toBeNull()
    })

    it('reads a profile loaded after the stage was created', () => {
      setup()
      ;(TestBed.inject(ConfigurationsService) as any).userProfile = { userId: 'u-3', firstName: 'Priya', lastName: 'Nair' }
      expect(component.currentUser()).toEqual({ userId: 'u-3', name: 'Priya Nair' })
    })

    it('exposes currentUser from the profile', () => {
      setup({ userProfile: { userId: 'u-9', givenName: 'Meera', profileImage: 'm.png' } })
      expect(component.currentUser()).toEqual({ userId: 'u-9', name: 'Meera', avatarUrl: 'm.png' })
    })
  })
})
