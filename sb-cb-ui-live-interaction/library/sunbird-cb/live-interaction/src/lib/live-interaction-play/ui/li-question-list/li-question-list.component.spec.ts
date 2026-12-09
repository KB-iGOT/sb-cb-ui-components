import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatIconModule } from '@angular/material/icon'
import { LiPlayQuestion } from '../../models/li-play.model'
import { liPlayQuestionFrom } from '../../services/rts-adapter'
import { LiStatusPillComponent } from '../li-status-pill/li-status-pill.component'
import { LiQuestionListComponent, liQuestionTypeLabel } from './li-question-list.component'

const questions: LiPlayQuestion[] = [
  liPlayQuestionFrom({
    type: 'SINGLE', mode: 'GRADED', text: '<p>First <script>x()</script><b>bold</b></p>',
    options: [{ id: 'o1', text: 'A' }, { id: 'o2', text: 'B' }], correctOptionIds: ['o1'],
  }, 0),
  liPlayQuestionFrom({ type: 'MULTI', mode: 'POLL', text: 'Second', options: [{ id: 'o1', text: 'A' }, { id: 'o2', text: 'B' }] }, 1),
  liPlayQuestionFrom({ type: 'WORD_CLOUD', text: 'Third' }, 2),
  liPlayQuestionFrom({ type: 'TEXT', text: 'Fourth' }, 3),
]

describe('LiQuestionListComponent', () => {
  let fixture: ComponentFixture<LiQuestionListComponent>
  let element: HTMLElement
  let selected: number[]

  function render(inputs: Partial<LiQuestionListComponent>): void {
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, (inputs as any)[key]))
    fixture.detectChanges()
  }

  function row(index: number): HTMLElement {
    return element.querySelector(`.li-qrow[data-index="${index}"]`) as HTMLElement
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [MatIconModule], declarations: [LiQuestionListComponent, LiStatusPillComponent] })
    fixture = TestBed.createComponent(LiQuestionListComponent)
    element = fixture.nativeElement
    selected = []
    fixture.componentInstance.questionSelect.subscribe((index: number) => selected.push(index))
    render({ questions, cursor: 1, statuses: ['completed', 'showing', null, null] })
  })

  it('lists every question with its badge, type and sanitized text', () => {
    expect(Array.from(element.querySelectorAll('.li-qbadge')).map(badge => badge.textContent!.trim())).toEqual(['Q1', 'Q2', 'Q3', 'Q4'])
    expect(Array.from(element.querySelectorAll('.li-qrow-type')).map(type => type.textContent!.trim()))
      .toEqual(['Single choice', 'Multiple choice', 'Word cloud', 'Open-ended'])
    const text = row(0).querySelector('.li-qrow-text') as HTMLElement
    expect(text.querySelector('b')!.textContent).toBe('bold')
    expect(text.querySelector('script')).toBeNull()
  })

  it('fills the cursor\'s badge and shows Completed / Currently Showing chips', () => {
    expect(row(1).querySelector('.li-qbadge--filled')).toBeTruthy()
    expect(row(0).querySelector('.li-qbadge--filled')).toBeNull()
    expect(row(1).querySelector('.li-qrow-head')!.getAttribute('aria-current')).toBe('true')
    expect(row(0).querySelector('.li-pill--completed')!.textContent!.trim()).toBe('Completed')
    expect(row(1).querySelector('.li-pill--showing')!.textContent!.trim()).toBe('Currently Showing')
    expect(row(2).querySelector('sb-uic-li-status-pill')).toBeNull()
  })

  it('emits the row\'s index when clicked', () => {
    (row(2).querySelector('.li-qrow-head') as HTMLElement).click()
    expect(selected).toEqual([2])
  })

  it('expands a row to its options read-only, without selecting it or showing the answer key', () => {
    (row(0).querySelector('.li-qrow-toggle') as HTMLButtonElement).click()
    fixture.detectChanges()
    expect(selected).toEqual([])
    const inputs = Array.from(row(0).querySelectorAll('.li-qrow-option input')) as HTMLInputElement[]
    expect(inputs.map(input => [input.type, input.disabled, input.checked])).toEqual([['radio', true, false], ['radio', true, false]])
    expect(row(0).querySelector('.li-qrow-toggle')!.getAttribute('aria-expanded')).toBe('true')

    ;(row(1).querySelector('.li-qrow-toggle') as HTMLButtonElement).click()
    ;(row(2).querySelector('.li-qrow-toggle') as HTMLButtonElement).click()
    fixture.detectChanges()
    expect((row(1).querySelector('.li-qrow-option input') as HTMLInputElement).type).toBe('checkbox')
    expect(row(2).querySelector('.li-qrow-hint')!.textContent!.trim()).toBe('Learners answer in 1 to 3 words')

    ;(row(0).querySelector('.li-qrow-toggle') as HTMLButtonElement).click()
    fixture.detectChanges()
    expect(row(0).querySelector('.li-qrow-body')).toBeNull()
  })

  it('has no chevron when not expandable', () => {
    render({ expandable: false })
    expect(element.querySelector('.li-qrow-toggle')).toBeNull()
  })

  it('labels types', () => {
    const labels = { typeSingle: 'S', typeMulti: 'M', typeText: 'T', typeWordCloud: 'W' }
    expect(liQuestionTypeLabel({ type: 'TEXT' }, labels)).toBe('T')
    expect(liQuestionTypeLabel(null, labels)).toBe('')
  })
})
