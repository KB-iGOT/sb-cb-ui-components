import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatIconModule } from '@angular/material/icon'
import { LiCountUpDirective } from '../../directives/li-count-up.directive'
import { liPlayQuestionFrom } from '../../services/rts-adapter'
import { LI_PLAY_DEFAULT_LABELS } from '../../tokens/li-play.tokens'
import { LiCountdownComponent } from '../li-countdown/li-countdown.component'
import { LiOptionBarsComponent } from '../li-option-bars/li-option-bars.component'
import { LiQuestionCardComponent } from '../li-question-card/li-question-card.component'
import { LiResultsComponent } from '../li-results/li-results.component'
import { LiStatusPillComponent } from '../li-status-pill/li-status-pill.component'
import { LiTextAnswersComponent } from '../li-text-answers/li-text-answers.component'
import { LiWordCloudComponent } from '../li-word-cloud/li-word-cloud.component'
import { LiLiveResultsCardComponent, LiLiveResultsCardState } from './li-live-results-card.component'

const single = liPlayQuestionFrom({
  type: 'SINGLE', mode: 'GRADED', text: '<p>Which <b>one</b>?</p>',
  options: [{ id: 'o1', text: 'A' }, { id: 'o2', text: 'B' }], correctOptionIds: ['o2'],
}, 0)

function state(extra: Partial<LiLiveResultsCardState> = {}): LiLiveResultsCardState {
  return {
    question: single, responded: 34, status: { kind: 'live', label: 'Live' }, meta: 'Single choice · 34 answered · 30s timer',
    showCountdown: true, endsAt: Date.now() + 30000, clockOffset: 0, closed: false, endingSoonSec: 10,
    results: { total: 34, counts: [14, 20] }, revealed: false, correctIds: ['o2'], textItems: [], showNames: true,
    joined: 34, resultsClosed: false, ...extra,
  }
}

describe('LiLiveResultsCardComponent and the pieces inside it', () => {
  let fixture: ComponentFixture<LiLiveResultsCardComponent>
  let element: HTMLElement

  function render(value: LiLiveResultsCardState | null, extra: Record<string, any> = {}): void {
    fixture.componentRef.setInput('state', value)
    fixture.componentRef.setInput('labels', LI_PLAY_DEFAULT_LABELS)
    Object.keys(extra).forEach(key => fixture.componentRef.setInput(key, extra[key]))
    fixture.detectChanges()
  }

  function text(selector: string): string {
    const found = element.querySelector(selector)
    return found ? found.textContent!.replace(/\s+/g, ' ').trim() : ''
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MatIconModule],
      declarations: [
        LiLiveResultsCardComponent, LiQuestionCardComponent, LiResultsComponent, LiOptionBarsComponent, LiWordCloudComponent,
        LiTextAnswersComponent, LiCountdownComponent, LiStatusPillComponent, LiCountUpDirective,
      ],
    })
    fixture = TestBed.createComponent(LiLiveResultsCardComponent)
    element = fixture.nativeElement
  })

  afterEach(() => fixture.destroy())

  it('shows the header, the question card with countdown and bars, and the footer', () => {
    render(state())
    expect(text('.li-live-title')).toBe('Live results')
    expect(text('.li-live-responded')).toBe('34 responded')
    expect(text('.li-live-hint')).toBe('Share this tab with learners and keep the facilitator controls on the right')
    expect(text('.li-live-status')).toBe('Live')
    expect(text('.li-qbadge')).toBe('Q1')
    expect(text('.li-qcard-meta')).toBe('Single choice · 34 answered · 30s timer')
    expect(element.querySelector('.li-qcard-text b')!.textContent).toBe('one')
    expect(text('.li-countdown-text')).toBe('0:30')
    expect(element.querySelectorAll('.li-bar').length).toBe(2)
    expect(element.querySelector('.li-bar--leader')!.getAttribute('data-option-id')).toBe('o2')
    expect(text('.li-live-footer-text')).toBe('34 learners joined · 34 responses received')
    expect(element.querySelector('.li-live-closed')).toBeNull()
  })

  it('says Results closed and stops the countdown when answers close', () => {
    render(state({ closed: true, resultsClosed: true }))
    expect(text('.li-live-closed')).toBe('Results closed')
    expect(element.querySelector('.li-countdown--closed')).toBeTruthy()
  })

  it('turns the correct bar green on reveal', () => {
    render(state({ revealed: true }))
    expect(element.querySelector('.li-bar--correct')!.getAttribute('data-option-id')).toBe('o2')
    expect(element.querySelector('[data-option-id="o1"]')!.className).toMatch(/li-bar--(leader|other)/)
  })

  it('shows empty grey bars and 0 counts before any answer', () => {
    render(state({ responded: 0, joined: 0, results: null, showCountdown: false, status: null }))
    expect(element.querySelectorAll('.li-bar--empty').length).toBe(2)
    expect(text('.li-live-responded')).toBe('0 responded')
    expect(text('.li-live-footer-text')).toBe('0 learners joined · 0 responses received')
    expect(element.querySelector('sb-uic-li-countdown')).toBeNull()
  })

  it('shows a word cloud and open-ended cards by type', () => {
    render(state({ question: liPlayQuestionFrom({ type: 'WORD_CLOUD', text: 'Words' }, 3), results: { words: [['design', 2]] } }))
    expect(text('.li-cloud-word')).toBe('design')
    render(state({
      question: liPlayQuestionFrom({ type: 'TEXT', text: 'Why' }, 4), results: null,
      textItems: [{ text: 'Because', name: 'Anita', at: '00:03 ago' }],
    }))
    expect(text('.li-answer-text')).toBe('Because')
    expect(text('.li-answer-meta')).toBe('Anita · 00:03 ago')
  })

  it('hides names and the hint for the stage', () => {
    render(state({ question: liPlayQuestionFrom({ type: 'TEXT', text: 'Why' }, 4), showNames: false, textItems: [{ text: 'Hi', name: 'Anita' }] }),
      { showHint: false })
    expect(element.querySelector('.li-live-hint')).toBeNull()
    expect(text('.li-answer-text')).toBe('Hi')
    expect(element.querySelector('.li-answer-meta')).toBeNull()
  })

  it('shows the empty text with no question', () => {
    render(state({ question: null }), { labels: { ...LI_PLAY_DEFAULT_LABELS, noQuestions: 'Nothing yet' } })
    expect(text('.li-live-empty')).toBe('Nothing yet')
  })
})
