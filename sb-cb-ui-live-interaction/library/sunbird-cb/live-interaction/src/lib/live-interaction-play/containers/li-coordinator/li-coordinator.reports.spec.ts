import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatDialog } from '@angular/material/dialog'
import { MatSnackBar } from '@angular/material/snack-bar'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { ConfigurationsService, EventService } from '@sunbird-cb/utils-v2'
import { Observable, Subject, of, throwError } from 'rxjs'
import { LiveInteractionPlayModule } from '../../live-interaction-play.module'
import { LiContext, LiPerson, LiReport, LiRunStatus } from '../../models/li-play.model'
import { LiQuestion } from '../../models/li-question.model'
import { FakeRtsConnection } from '../../services/fake-rts-connection'
import { LI_PLAY_HOST, LI_RTS_CONNECTION_FACTORY, LiPlayHost } from '../../tokens/li-play.tokens'
import { LiCoordinatorComponent } from './li-coordinator.component'

const context: LiContext = { programId: 'do_program', batchId: 'batch-1', sessionId: 'session-1', groupId: 'group-1' }

const QUESTIONS: LiQuestion[] = [
  {
    type: 'SINGLE', mode: 'GRADED', text: 'Which is first?',
    options: [{ id: 'o1', text: 'Alpha' }, { id: 'o2', text: 'Beta' }], correctOptionIds: ['o2'],
  },
  {
    type: 'MULTI', mode: 'GRADED', text: 'Which apply?',
    options: [{ id: 'o1', text: 'One' }, { id: 'o2', text: 'Two' }, { id: 'o3', text: 'Three' }], correctOptionIds: ['o1', 'o3'],
  },
  { type: 'SINGLE', mode: 'POLL', text: 'How do you feel?', options: [{ id: 'o1', text: 'Good' }, { id: 'o2', text: 'Meh' }] },
  { type: 'WORD_CLOUD', text: 'In a word?', maxChars: 30 },
  { type: 'TEXT', text: 'Anything else?', maxChars: 300 },
]

/** four of the five questions ran; the poll did not */
const REPORT: LiReport = {
  roomId: 'room-fake',
  questions: [
    { questionIndex: 0, total: 10, counts: [2, 8] },
    { questionIndex: 1, total: 4, counts: [3, 1, 2] },
    { questionIndex: 3, total: 3, words: [['design', 3], ['users', 1]] },
    { questionIndex: 4, total: 2, textAnswers: [{ text: 'More examples', name: 'Anita Sharma' }, { text: 'Slower' }] },
  ],
}

const anita: LiPerson = { userId: 'u1', name: 'Anita Sharma', connected: true, code: 'KY-31077' }
const rahul: LiPerson = { userId: 'u2', name: 'Rahul Verma', connected: false }

interface Raised {
  subType: string
  id: string
  target?: string
  pageid?: string
}

describe('LiCoordinatorComponent: Reports', () => {
  let fixture: ComponentFixture<LiCoordinatorComponent>
  let component: LiCoordinatorComponent
  let element: HTMLElement
  let fake: FakeRtsConnection
  let host: LiPlayHost
  let events: { raiseInteractTelemetry: jest.Mock }
  let getReport: jest.Mock
  let getRespondents: jest.Mock

  function setup(status: LiRunStatus, hostOverrides: Partial<LiPlayHost> = {}, tab = 'reports',
                 without: ('getReport' | 'getRespondents')[] = [], connect = true): void {
    fake = new FakeRtsConnection({ status })
    host = {
      getQuestionGroup: jest.fn(() => of({ groupId: 'group-1', title: 'Design Understanding', questions: QUESTIONS })),
      getRtsCode: jest.fn(() => of('ABC123')),
      join: jest.fn(() => of({ pass: 'p', role: 'COORDINATOR' as const })),
      getQrImageUrl: jest.fn(() => of('qr.png')),
      getReport,
      getRespondents,
      ...hostOverrides,
    }
    without.forEach(name => delete (host as any)[name])
    TestBed.configureTestingModule({
      imports: [LiveInteractionPlayModule, NoopAnimationsModule],
      providers: [
        { provide: LI_PLAY_HOST, useValue: host },
        { provide: LI_RTS_CONNECTION_FACTORY, useValue: () => fake },
        { provide: EventService, useValue: events },
        { provide: ConfigurationsService, useValue: { userProfile: null } },
      ],
    })
    TestBed.overrideProvider(MatDialog, { useValue: { open: jest.fn(() => ({ afterClosed: () => of(true) })) } })
    TestBed.overrideProvider(MatSnackBar, { useValue: { open: jest.fn() } })
    fixture = TestBed.createComponent(LiCoordinatorComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('context', context)
    fixture.componentRef.setInput('tab', connect ? 'lobby' : tab)
    fixture.detectChanges()
    if (connect) {
      // the PC has launched: the socket is open (Launch's validate is covered in li-coordinator.component.spec);
      // then the tab opens, so the status is known when Reports first renders
      fake.connect('ABC123')
      fixture.detectChanges()
      fixture.componentRef.setInput('tab', tab)
      fixture.detectChanges()
    }
    element = fixture.nativeElement
  }

  function render(): void {
    fixture.detectChanges()
  }

  function text(selector: string): string {
    const found = element.querySelector(selector)
    return found ? (found.textContent || '').replace(/\s+/g, ' ').trim() : ''
  }

  function all(selector: string): HTMLElement[] {
    return Array.from(element.querySelectorAll(selector)) as HTMLElement[]
  }

  function click(selector: string, root: ParentNode = element): void {
    (root.querySelector(selector) as HTMLElement).click()
    render()
  }

  function card(index: number): HTMLElement {
    return all('sb-uic-li-report-question')[index]
  }

  function tab(index: number): void {
    all('.li-tab')[index].click()
    render()
  }

  /** the edata of every event so far, then forgets them */
  function raised(): Raised[] {
    const calls = events.raiseInteractTelemetry.mock.calls.map(call => call[0])
    events.raiseInteractTelemetry.mockClear()
    return calls.map(({ type, ...rest }) => rest)
  }

  beforeEach(() => {
    events = { raiseInteractTelemetry: jest.fn() }
    getReport = jest.fn((): Observable<LiReport> => of(REPORT))
    getRespondents = jest.fn((_ctx: LiContext, _index: number, optionId?: string): Observable<LiPerson[]> =>
      of(optionId === 'o2' ? [anita, rahul] : optionId ? [rahul] : [anita]))
  })

  afterEach(() => {
    if (fixture) {
      fixture.destroy()
    }
  })

  it('not started (no socket): asks the server anyway, and shows what it answers', () => {
    getReport.mockImplementation(() => throwError({ status: 409, error: { params: { err: 'RTS_SESSION_NOT_ENDED' } } }))
    setup('WAITING', {}, 'reports', [], false)
    expect(component.statusPill()).toEqual({ kind: 'waiting', label: 'Not started' })
    expect(getReport).toHaveBeenCalledTimes(1)
    expect(getReport).toHaveBeenCalledWith(context)
    expect(text('.li-reports-waiting span')).toBe('Reports appear here after the live interaction ends')
    fixture.destroy()
    TestBed.resetTestingModule()
    getReport.mockImplementation(() => of(REPORT))
    setup('WAITING', {}, 'reports', [], false)
    expect(all('sb-uic-li-report-question').length).toBe(5)
  })

  it('before launch: asks the server, and its "not ended" refusal shows the empty state', () => {
    const notEnded = new Subject<LiReport>()
    getReport.mockImplementation(() => notEnded)
    setup('WAITING')
    expect(getReport).toHaveBeenCalledTimes(1)
    expect(getReport).toHaveBeenCalledWith(context, 'room-fake')
    expect(text('.li-reports-loading')).toBe('Loading report…')
    notEnded.error({ status: 409, error: { params: { err: 'RTS_SESSION_NOT_ENDED' } } })
    render()
    expect(text('.li-reports-waiting span')).toBe('Reports appear here after the live interaction ends')
    expect(element.querySelector('.li-reports-error')).toBeNull()
    expect(component.reportNotEnded()).toBe(true)
  })

  it('before launch: shows the report when the server has one (an earlier run of this session)', () => {
    setup('WAITING')
    expect(getReport).toHaveBeenCalledTimes(1)
    expect(all('sb-uic-li-report-question').length).toBe(5)
  })

  it('during a live run: "Live now: see Question Deck", and the link opens the deck', () => {
    setup('LIVE')
    const tabs: string[] = []
    component.tabChange.subscribe((value: string) => tabs.push(value))
    expect(text('.li-reports-live span')).toBe('Live now: see Question Deck')
    click('.li-reports-link')
    expect(element.querySelector('.li-deck')).toBeTruthy()
    expect(tabs).toEqual(['deck'])
    expect(raised()).toEqual([{ subType: 'reports', id: 'li-tab-deck' }])
    expect(getReport).not.toHaveBeenCalled()
  })

  it('paused: still points to the deck', () => {
    setup('PAUSED')
    expect(text('.li-reports-live span')).toBe('Live now: see Question Deck')
  })

  it('ended: loads the report once and shows a card per form question in order, with counts, % correct and bars', () => {
    setup('ENDED')
    expect(getReport).toHaveBeenCalledTimes(1)
    expect(getReport).toHaveBeenCalledWith(context, 'room-fake')
    expect(text('.li-reports-heading')).toBe('QUESTION BY QUESTION')
    expect(all('.li-rq-badge').map(badge => badge.textContent!.trim())).toEqual(['1', '2', '3', '4', '5'])
    expect(all('.li-rq-type span').map(type => type.textContent!.trim())).toEqual([
      'Single choice · graded', 'Multiple choice · graded', 'Single choice · poll', 'Word cloud', 'Open-ended',
    ])
    expect(all('.li-rq-responses').map(item => item.textContent!.trim()))
      .toEqual(['10 responses', '4 responses', '0 responses', '3 responses', '2 responses'])
    // single choice without correctCount: the correct option's count over the responses
    expect(text('.li-rq-correct')).toBe('80% correct')
    // multiple choice without correctCount: no % correct
    expect(card(1).querySelector('.li-rq-correct')).toBeNull()
    expect(Array.from(card(0).querySelectorAll('.li-bar')).map(bar => bar.classList.contains('li-bar--correct')))
      .toEqual([false, true])
    expect(card(0).querySelectorAll('.li-bar--report').length).toBe(1)
    // the poll did not run
    expect((card(2).querySelector('.li-rq-empty') as HTMLElement).textContent!.trim()).toBe('No responses')
    expect(card(3).querySelector('sb-uic-li-word-cloud')).toBeTruthy()
    expect(Array.from(card(4).querySelectorAll('.li-answer-name')).map(name => name.textContent)).toEqual(['Anita Sharma', 'Anonymous'])
    render()
    expect(getReport).toHaveBeenCalledTimes(1)
  })

  it('shows "Loading report…" until the report arrives', () => {
    const reply = new Subject<LiReport>()
    getReport.mockImplementation(() => reply)
    setup('ENDED')
    expect(text('.li-reports-loading')).toBe('Loading report…')
    reply.next(REPORT)
    render()
    expect(all('sb-uic-li-report-question').length).toBe(5)
  })

  it('a failed load shows "Couldn\'t load the report" with Retry, which loads again and raises li-report-retry', () => {
    let fail = true
    getReport.mockImplementation(() => fail ? throwError(new Error('500')) : of(REPORT))
    setup('ENDED')
    expect(text('.li-reports-error span')).toBe('Couldn\'t load the report')
    expect(raised()).toEqual([])
    fail = false
    click('.li-reports-retry')
    expect(getReport).toHaveBeenCalledTimes(2)
    expect(all('sb-uic-li-report-question').length).toBe(5)
    expect(raised()).toEqual([{ subType: 'reports', id: 'li-report-retry' }])
  })

  it('a report source that completes empty shows the cards with no responses', () => {
    getReport.mockImplementation(() => new Observable<LiReport>(subscriber => subscriber.complete()))
    setup('ENDED')
    expect(all('.li-rq-responses').map(item => item.textContent!.trim())).toEqual(Array(5).fill('0 responses'))
  })

  it('a refused load before the run, then the run ends: loads again', () => {
    getReport.mockImplementation(() => throwError({ status: 409, error: { params: { err: 'RTS_SESSION_NOT_ENDED' } } }))
    setup('WAITING')
    expect(getReport).toHaveBeenCalledTimes(1)
    fake.emit({ event: 'SESSION_STARTED', data: {} })
    render()
    expect(text('.li-reports-live span')).toBe('Live now: see Question Deck')
    getReport.mockImplementation(() => of(REPORT))
    fake.emit({ event: 'SESSION_ENDED', data: { reason: 'COORDINATOR_ENDED' } })
    fake.simulateClose(1000)
    render()
    expect(getReport).toHaveBeenCalledTimes(2)
    expect(all('sb-uic-li-report-question').length).toBe(5)
  })

  it('loads once when the run ends while Reports is open', () => {
    setup('LIVE')
    expect(getReport).not.toHaveBeenCalled()
    fake.emit({ event: 'SESSION_ENDED', data: { reason: 'COORDINATOR_ENDED' } })
    fake.simulateClose(1000)
    render()
    expect(getReport).toHaveBeenCalledTimes(1)
    expect(all('sb-uic-li-report-question').length).toBe(5)
    fake.emit({ event: 'PARTICIPANT_LEFT', data: { userId: 'x', connected: 0 } })
    render()
    expect(getReport).toHaveBeenCalledTimes(1)
  })

  it('loads when the PC opens Reports after the end (View report), and again on each later opening', () => {
    setup('ENDED', {}, 'lobby')
    expect(getReport).not.toHaveBeenCalled()
    click('.li-qr-overlay--message button')
    expect(getReport).toHaveBeenCalledTimes(1)
    expect(all('sb-uic-li-report-question').length).toBe(5)
    tab(1)
    tab(2)
    expect(getReport).toHaveBeenCalledTimes(2)
  })

  it('loads when the tab input switches to Reports on an ended run', () => {
    setup('ENDED', {}, 'lobby')
    expect(getReport).not.toHaveBeenCalled()
    fixture.componentRef.setInput('tab', 'reports')
    render()
    expect(getReport).toHaveBeenCalledTimes(1)
    expect(all('sb-uic-li-report-question').length).toBe(5)
  })

  it('a getReport that throws shows the error, and Retry loads again', () => {
    let fail = true
    getReport.mockImplementation(() => {
      if (fail) {
        throw new Error('boom')
      }
      return of(REPORT)
    })
    setup('ENDED')
    expect(element.querySelector('.li-reports-error')).toBeTruthy()
    fail = false
    click('.li-reports-retry')
    expect(getReport).toHaveBeenCalledTimes(2)
    expect(all('sb-uic-li-report-question').length).toBe(5)
  })

  it('without getReport: "Reports aren\'t available yet"; without getRespondents: no Who responded', () => {
    setup('ENDED', {}, 'reports', ['getReport'])
    expect(text('.li-reports-unavailable span')).toBe('Reports aren\'t available yet')
    fixture.destroy()
    TestBed.resetTestingModule()
    setup('ENDED', {}, 'reports', ['getRespondents'])
    expect(all('sb-uic-li-report-question').length).toBe(5)
    expect(element.querySelector('.li-rq-toggle')).toBeNull()
  })

  it('Who responded on a choice question: first option selected, then tapping B lists its people, with telemetry', () => {
    setup('ENDED')
    events.raiseInteractTelemetry.mockClear()
    const first = card(0)
    click('.li-rq-toggle', first)
    expect(getRespondents).toHaveBeenLastCalledWith(context, 0, 'o1')
    expect(Array.from(first.querySelectorAll('.li-rq-option--selected')).map(option => option.getAttribute('data-option-id')))
      .toEqual(['o1'])
    click('.li-rq-option[data-option-id="o2"]', first)
    expect(getRespondents).toHaveBeenLastCalledWith(context, 0, 'o2')
    expect(Array.from(first.querySelectorAll('.li-rq-option--selected')).map(option => option.getAttribute('data-option-id')))
      .toEqual(['o2'])
    expect(Array.from(first.querySelectorAll('.li-rq-person')).map(row => [
      row.querySelector('.li-person-avatar')!.textContent!.trim(),
      row.querySelector('.li-person-name')!.textContent,
      (row.querySelector('.li-person-id') || { textContent: null }).textContent,
    ])).toEqual([['AS', 'Anita Sharma', 'KY-31077'], ['RV', 'Rahul Verma', null]])
    click('.li-rq-option[data-option-id="o1"]', first)
    click('.li-rq-toggle', first)
    expect(getRespondents).toHaveBeenCalledTimes(2)
    expect(raised()).toEqual([
      { subType: 'reports', id: 'li-report-respondents-open', target: 'Q1' },
      { subType: 'reports', id: 'li-report-option', target: 'Q1', pageid: 'o2' },
      { subType: 'reports', id: 'li-report-option', target: 'Q1', pageid: 'o1' },
      { subType: 'reports', id: 'li-report-respondents-close', target: 'Q1' },
    ])
  })

  it('Who responded on a word cloud lists everyone; an open-ended question has none', () => {
    setup('ENDED')
    expect(card(4).querySelector('.li-rq-toggle')).toBeNull()
    click('.li-rq-toggle', card(3))
    expect(getRespondents).toHaveBeenLastCalledWith(context, 3)
    expect(card(3).querySelector('.li-rq-options')).toBeNull()
    expect(Array.from(card(3).querySelectorAll('.li-person-name')).map(name => name.textContent)).toEqual(['Anita Sharma'])
  })

  it('Who responded with nobody says No responses', () => {
    getRespondents.mockImplementation(() => of([]))
    setup('ENDED')
    click('.li-rq-toggle', card(3))
    expect(getRespondents).toHaveBeenLastCalledWith(context, 3)
    expect((card(3).querySelector('.li-rq-people-empty') as HTMLElement).textContent!.trim()).toBe('No responses')
  })

  it('a respondents load error shows an inline Retry; on a graded multiple choice it reloads the whole question', () => {
    let fail = true
    getRespondents.mockImplementation(() => fail ? throwError(new Error('500')) : of([anita]))
    setup('ENDED')
    events.raiseInteractTelemetry.mockClear()
    click('.li-rq-toggle', card(1))
    expect(card(1).querySelector('.li-rq-people-error')).toBeTruthy()
    fail = false
    click('.li-rq-retry', card(1))
    expect(getRespondents).toHaveBeenLastCalledWith(context, 1)
    expect(card(1).querySelector('.li-rq-options')).toBeNull()
    expect(Array.from(card(1).querySelectorAll('.li-person-name')).map(name => name.textContent)).toEqual(['Anita Sharma'])
    expect(raised()).toEqual([
      { subType: 'reports', id: 'li-report-respondents-open', target: 'Q2' },
      { subType: 'reports', id: 'li-report-retry', target: 'Q2' },
    ])
  })

  it('drops the report when the context changes, and loads the new run\'s', () => {
    const replies: Subject<LiReport>[] = []
    getReport.mockImplementation(() => {
      replies.push(new Subject<LiReport>())
      return replies[replies.length - 1]
    })
    setup('ENDED')
    replies[0].next(REPORT)
    render()
    expect(all('sb-uic-li-report-question').length).toBe(5)
    const other = { ...context, sessionId: 'session-2' }
    fixture.componentRef.setInput('context', other)
    render()
    expect(getReport).toHaveBeenCalledTimes(1)
    // the PC launches the new one; the same (fake) room answers for it: it is ENDED, so the new run's report loads
    fake.connect('ABC123')
    render()
    expect(getReport).toHaveBeenCalledTimes(2)
    expect(getReport).toHaveBeenLastCalledWith(other, 'room-fake')
    expect(component.report()).toBeNull()
    expect(text('.li-reports-loading')).toBe('Loading report…')
    // a late reply for the old run is ignored
    replies[0].next({ questions: [] })
    replies[1].next(REPORT)
    render()
    expect(all('sb-uic-li-report-question').length).toBe(5)
  })

  it('a load refused as not ended shows the empty state; too many reads says wait; others fail plainly', () => {
    getReport.mockImplementation(() => throwError({ status: 409, error: { params: { err: 'RTS_SESSION_NOT_ENDED' } } }))
    setup('ENDED')
    expect(text('.li-reports-waiting span')).toBe('Reports appear here after the live interaction ends')
    getReport.mockImplementation(() => throwError({ status: 429, error: { params: { err: 'RTS_TOO_MANY_REQUESTS' } } }))
    tab(1)
    tab(2)
    expect(component.reportNotEnded()).toBe(false)
    expect(text('.li-reports-error span')).toBe('Too many requests. Please wait a minute and try again.')
    getReport.mockImplementation(() => throwError({ status: 500, error: { params: { err: 'RTS_INTERNAL' } } }))
    click('.li-reports-retry')
    expect(text('.li-reports-error span')).toBe('Couldn\'t load the report')
  })

  describe('Download report', () => {
    let downloadReport: jest.Mock

    beforeEach(() => {
      jest.useFakeTimers()
      downloadReport = jest.fn((): Observable<void> => of(undefined))
    })

    afterEach(() => {
      if (fixture) {
        fixture.destroy()
      }
      jest.runOnlyPendingTimers()
      jest.useRealTimers()
    })

    it('without the host\'s downloadReport: no Download report menu', () => {
      setup('ENDED')
      expect(component.downloadAvailable).toBe(false)
      expect(element.querySelector('.li-reports-download-btn')).toBeNull()
    })

    it('sits in the tab row, after the tabs, only on Reports, whatever the report shows', () => {
      getReport.mockImplementation(() => throwError({ status: 409, error: { params: { err: 'RTS_SESSION_NOT_ENDED' } } }))
      setup('WAITING', { downloadReport })
      expect(element.querySelector('.li-reports-waiting')).toBeTruthy()
      const menu = element.querySelector('.li-tabs-row .li-tabs-actions sb-uic-li-report-download') as HTMLElement
      expect(menu).toBeTruthy()
      expect(text('.li-reports-download-btn')).toBe('Download report')
      expect((element.querySelector('.li-reports-download-btn') as HTMLButtonElement).disabled).toBe(false)
      const row = Array.from(element.querySelector('.li-tabs-row')!.querySelectorAll('nav, sb-uic-li-report-download'))
      expect(row.map(node => node.tagName.toLowerCase())).toEqual(['nav', 'sb-uic-li-report-download'])
      tab(0)
      expect(element.querySelector('sb-uic-li-report-download')).toBeNull()
      tab(2)
      expect(element.querySelector('sb-uic-li-report-download')).toBeTruthy()
    })

    it('is disabled while the run is live or paused, and downloads nothing', () => {
      setup('LIVE', { downloadReport })
      const button = element.querySelector('.li-reports-download-btn') as HTMLButtonElement
      expect(button.disabled).toBe(true)
      expect(component.downloadDisabled()).toBe(true)
      component.downloadReport('RESPONDENTS')
      expect(downloadReport).not.toHaveBeenCalled()
      fake.emit({ event: 'SESSION_ENDED', data: { reason: 'COORDINATOR_ENDED' } })
      fake.simulateClose(1000)
      render()
      expect(button.disabled).toBe(false)
    })

    it('each option downloads its report through the host, with li-report-download telemetry', () => {
      setup('ENDED', { downloadReport })
      expect(component.downloadAvailable).toBe(true)
      events.raiseInteractTelemetry.mockClear()
      click('.li-reports-download-btn')
      click('.li-reports-download-item[data-type="RESPONDENTS"]')
      expect(downloadReport).toHaveBeenLastCalledWith(context, 'RESPONDENTS')
      click('.li-reports-download-btn')
      click('.li-reports-download-item[data-type="QUESTION_RESULTS"]')
      expect(downloadReport).toHaveBeenLastCalledWith(context, 'QUESTION_RESULTS')
      expect(downloadReport).toHaveBeenCalledTimes(2)
      expect(raised()).toEqual([
        { subType: 'reports', id: 'li-report-download', pageid: 'RESPONDENTS' },
        { subType: 'reports', id: 'li-report-download', pageid: 'QUESTION_RESULTS' },
      ])
      expect(component.reportDownloading()).toBeNull()
      expect(element.querySelector('.li-reports-download-error')).toBeNull()
    })

    it('shows "Preparing…" while the file is fetched, and takes one download at a time', () => {
      const reply = new Subject<void>()
      downloadReport.mockImplementation(() => reply)
      setup('ENDED', { downloadReport })
      component.downloadReport('RESPONDENTS')
      render()
      const button = element.querySelector('.li-reports-download-btn') as HTMLButtonElement
      expect(button.disabled).toBe(true)
      expect(text('.li-reports-download-btn')).toContain('Preparing…')
      component.downloadReport('QUESTION_RESULTS')
      expect(downloadReport).toHaveBeenCalledTimes(1)
      reply.complete()
      render()
      expect(button.disabled).toBe(false)
      expect(component.reportDownloading()).toBeNull()
    })

    it('a failed download says so under the menu; refusals in their own words; the next try clears it', () => {
      let failure: any = new Error('500')
      downloadReport.mockImplementation(() => failure ? throwError(failure) : of(undefined))
      setup('ENDED', { downloadReport })
      component.downloadReport('RESPONDENTS')
      render()
      expect(text('.li-reports-download-error')).toBe('Couldn\'t download the report')
      failure = { status: 409, error: { params: { err: 'RTS_SESSION_NOT_ENDED' } } }
      component.downloadReport('RESPONDENTS')
      render()
      expect(text('.li-reports-download-error')).toBe('Report will be available after the session ends')
      failure = { status: 429, error: { params: { err: 'RTS_TOO_MANY_REQUESTS' } } }
      component.downloadReport('QUESTION_RESULTS')
      render()
      expect(text('.li-reports-download-error')).toBe('Too many requests. Please wait a minute and try again.')
      failure = null
      component.downloadReport('QUESTION_RESULTS')
      render()
      expect(element.querySelector('.li-reports-download-error')).toBeNull()
    })

    it('a downloadReport that throws counts as a failed download', () => {
      downloadReport.mockImplementation(() => {
        throw new Error('boom')
      })
      setup('ENDED', { downloadReport })
      component.downloadReport('RESPONDENTS')
      render()
      expect(text('.li-reports-download-error')).toBe('Couldn\'t download the report')
      expect(component.reportDownloading()).toBeNull()
    })

    it('a context change drops the download in flight and ignores its late reply', () => {
      const reply = new Subject<void>()
      downloadReport.mockImplementation(() => reply)
      setup('ENDED', { downloadReport })
      component.downloadReport('RESPONDENTS')
      expect(reply.observers.length).toBe(1)
      fixture.componentRef.setInput('context', { ...context, sessionId: 'session-2' })
      render()
      expect(reply.observers.length).toBe(0)
      expect(component.reportDownloading()).toBeNull()
      reply.error(new Error('late'))
      expect(component.reportDownloadError()).toBeNull()
    })
  })
})
