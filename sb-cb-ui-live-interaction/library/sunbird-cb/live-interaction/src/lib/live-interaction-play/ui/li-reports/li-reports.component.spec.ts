import { ComponentFixture, TestBed } from '@angular/core/testing'
import { of } from 'rxjs'
import { LiveInteractionPlayModule } from '../../live-interaction-play.module'
import { LiPlayQuestion } from '../../models/li-play.model'
import { liPlayQuestionFrom } from '../../services/rts-adapter'
import { LiReportAction } from '../li-report-question/li-report-question.component'
import { LiReportsComponent, liReportsView } from './li-reports.component'

const questions: LiPlayQuestion[] = [
  liPlayQuestionFrom({
    type: 'SINGLE', mode: 'GRADED', text: 'First', options: [{ id: 'o1', text: 'A' }, { id: 'o2', text: 'B' }],
    correctOptionIds: ['o1'],
  }, 0),
  liPlayQuestionFrom({ type: 'SINGLE', mode: 'POLL', text: 'Second', options: [{ id: 'o1', text: 'A' }, { id: 'o2', text: 'B' }] }, 1),
  liPlayQuestionFrom({ type: 'WORD_CLOUD', text: 'Third' }, 2),
  liPlayQuestionFrom({ type: 'TEXT', text: 'Fourth' }, 3),
]

describe('liReportsView', () => {
  it('picks the tab body: live first, then the report load; the server decides whether a report exists', () => {
    const report = { questions: [] }
    expect(liReportsView('LIVE', true, false, false, report)).toBe('live')
    expect(liReportsView('PAUSED', false, false, false, null)).toBe('live')
    expect(liReportsView('ENDED', false, true, false, report)).toBe('unavailable')
    expect(liReportsView('WAITING', false, false, false, null)).toBe('waiting')
    expect(liReportsView(null, true, false, false, null)).toBe('waiting')
    expect(liReportsView('WAITING', true, true, false, null)).toBe('loading')
    expect(liReportsView('ENDED', true, true, false, report)).toBe('loading')
    expect(liReportsView('WAITING', true, false, false, report)).toBe('report')
    expect(liReportsView('ENDED', true, false, false, report)).toBe('report')
    expect(liReportsView('WAITING', true, false, true, null, true)).toBe('waiting')
    expect(liReportsView('ENDED', true, false, true, null, true)).toBe('waiting')
    expect(liReportsView('WAITING', true, false, true, null)).toBe('error')
    expect(liReportsView('ENDED', true, false, true, null)).toBe('error')
    expect(liReportsView('ENDED', true, false, false, null)).toBe('error')
  })
})

describe('LiReportsComponent', () => {
  let fixture: ComponentFixture<LiReportsComponent>
  let element: HTMLElement

  function render(inputs: Partial<LiReportsComponent>): void {
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, (inputs as any)[key]))
    fixture.detectChanges()
  }

  function text(selector: string): string {
    const found = element.querySelector(selector)
    return found ? (found.textContent || '').replace(/\s+/g, ' ').trim() : ''
  }

  function all(selector: string): HTMLElement[] {
    return Array.from(element.querySelectorAll(selector)) as HTMLElement[]
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [LiveInteractionPlayModule] })
    fixture = TestBed.createComponent(LiReportsComponent)
    element = fixture.nativeElement
  })

  it('says reports come after the end before the run ends, or with no status', () => {
    render({ status: null, questions })
    expect(text('.li-reports-waiting span')).toBe('Reports appear here after the live interaction ends')
    render({ status: 'WAITING' })
    expect(text('.li-reports-waiting span')).toBe('Reports appear here after the live interaction ends')
    expect(element.querySelector('sb-uic-li-report-question')).toBeNull()
  })

  it('points to the Question Deck while live, and the link emits openDeck', () => {
    let opened = 0
    fixture.componentInstance.openDeck.subscribe(() => opened += 1)
    render({ status: 'LIVE' })
    expect(text('.li-reports-live span')).toBe('Live now: see Question Deck')
    ;(element.querySelector('.li-reports-link') as HTMLButtonElement).click()
    expect(opened).toBe(1)
    render({ status: 'PAUSED' })
    expect(element.querySelector('.li-reports-link')).toBeTruthy()
  })

  it('shows loading, then the error with Retry', () => {
    let retried = 0
    fixture.componentInstance.retry.subscribe(() => retried += 1)
    render({ status: 'ENDED', loading: true })
    expect(text('.li-reports-loading')).toBe('Loading report…')
    render({ loading: false, error: true })
    expect(text('.li-reports-error span')).toBe('Couldn\'t load the report')
    ;(element.querySelector('.li-reports-retry') as HTMLButtonElement).click()
    expect(retried).toBe(1)
  })

  it('says reports are not available without a report API', () => {
    render({ status: 'ENDED', available: false })
    expect(text('.li-reports-unavailable span')).toBe('Reports aren\'t available yet')
  })

  it('shows QUESTION BY QUESTION and one card per form question in form order; a question not run has 0 responses', () => {
    render({
      status: 'ENDED',
      questions,
      report: {
        questions: [
          { questionIndex: 3, total: 1, textAnswers: [{ text: 'Fine' }] },
          { questionIndex: 0, total: 4, counts: [3, 1] },
          { questionIndex: 2, total: 2, words: [['design', 2]] },
        ],
      },
    })
    expect(text('.li-reports-heading')).toBe('QUESTION BY QUESTION')
    expect(all('.li-rq-badge').map(badge => badge.textContent!.trim())).toEqual(['1', '2', '3', '4'])
    expect(all('.li-rq-responses').map(item => item.textContent!.trim())).toEqual(['4 responses', '0 responses', '2 responses', '1 response'])
    expect(all('.li-rq-correct').map(item => item.textContent!.trim())).toEqual(['75% correct'])
    const notRun = all('sb-uic-li-report-question')[1]
    expect((notRun.querySelector('.li-rq-empty') as HTMLElement).textContent!.trim()).toBe('No responses')
  })

  it('hides Who responded without a loader and relays the cards\' actions', () => {
    const ran = { questions: questions.map(question => ({ questionIndex: question.index, total: 1 })) }
    render({ status: 'ENDED', questions, report: ran })
    expect(element.querySelector('.li-rq-toggle')).toBeNull()
    const actions: LiReportAction[] = []
    fixture.componentInstance.reportAction.subscribe((action: LiReportAction) => actions.push(action))
    render({ respondentsLoader: () => of([]) })
    // an open-ended card (the 4th) names each answer, so it has no Who responded
    expect(all('.li-rq-toggle').length).toBe(3)
    expect(all('sb-uic-li-report-question')[3].querySelector('.li-rq-toggle')).toBeNull()
    all('.li-rq-toggle')[2].click()
    expect(actions).toEqual([{ action: 'open', questionIndex: 2 }])
  })

  it('says the form has no questions when there are none', () => {
    render({ status: 'ENDED', questions: [], report: { questions: [{ questionIndex: 0, total: 1 }] } })
    expect(text('.li-reports-empty')).toBe('This form has no questions.')
  })

  it('shows a refusal\'s own text instead of the plain failure', () => {
    render({ status: 'ENDED', error: true, errorText: 'Report will be available after the session ends' })
    expect(text('.li-reports-error span')).toBe('Report will be available after the session ends')
  })

  it('shows a refused "not ended yet" load as the empty state, not an error', () => {
    render({ status: 'WAITING', error: true, notEnded: true })
    expect(text('.li-reports-waiting span')).toBe('Reports appear here after the live interaction ends')
    expect(element.querySelector('.li-reports-retry')).toBeNull()
  })

  it('shows a loaded report whatever the local status says (the server decides when it exists)', () => {
    render({ status: 'WAITING', questions, report: { questions: [{ questionIndex: 0, total: 2, counts: [1, 1] }] } })
    expect(text('.li-reports-heading')).toBe('QUESTION BY QUESTION')
    expect(all('sb-uic-li-report-question').length).toBe(4)
  })

  it('shows why the last download failed, in any view', () => {
    render({ status: 'WAITING', downloadError: 'Couldn\'t download the report' })
    expect(text('.li-reports-download-error')).toBe('Couldn\'t download the report')
    expect(element.querySelector('.li-reports-waiting')).toBeTruthy()
    render({ downloadError: null })
    expect(element.querySelector('.li-reports-download-error')).toBeNull()
  })
})
