import { Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LiPlayQuestion } from '../../models/li-play.model'
import { liPlayQuestionFrom } from '../../services/rts-adapter'
import { LiQuestionCardComponent } from './li-question-card.component'

@Component({
  template: `<sb-uic-li-question-card [question]="question" [meta]="meta" [index]="index" [large]="large">
    <span liCardAside class="aside">0:30</span>
    <div class="body">results</div>
  </sb-uic-li-question-card>`,
  standalone: false,
})
class HostComponent {
  question: LiPlayQuestion | null = liPlayQuestionFrom({ type: 'TEXT', text: '<p>Why <i>this</i>?<script>x()</script></p>' }, 2)
  meta = 'Open-ended · 3 answered'
  index: number | null = null
  large = false
}

describe('LiQuestionCardComponent', () => {
  let fixture: ComponentFixture<HostComponent>
  let element: HTMLElement

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [HostComponent, LiQuestionCardComponent] })
    fixture = TestBed.createComponent(HostComponent)
    element = fixture.nativeElement
    fixture.detectChanges()
  })

  it('shows the badge, meta, the aside slot, the sanitized question and the projected body', () => {
    expect(element.querySelector('.li-qbadge')!.textContent!.trim()).toBe('Q3')
    expect(element.querySelector('.li-qcard-meta')!.textContent!.trim()).toBe('Open-ended · 3 answered')
    expect(element.querySelector('.li-qcard-aside .aside')).toBeTruthy()
    expect(element.querySelector('.li-qcard-text i')!.textContent).toBe('this')
    expect(element.querySelector('.li-qcard-text script')).toBeNull()
    expect(element.querySelector('.li-qcard-body .body')).toBeTruthy()
  })

  it('re-creates the text when the question changes, so it fades in', () => {
    const before = element.querySelector('.li-qcard-text')
    fixture.componentInstance.question = liPlayQuestionFrom({ type: 'TEXT', text: 'Next' }, 3)
    fixture.detectChanges()
    const after = element.querySelector('.li-qcard-text')
    expect(after).not.toBe(before)
    expect(after!.textContent).toBe('Next')
    expect(element.querySelector('.li-qbadge')!.textContent!.trim()).toBe('Q4')
  })

  it('takes an index and the large (stage) size', () => {
    fixture.componentInstance.index = 0
    fixture.componentInstance.large = true
    fixture.detectChanges()
    expect(element.querySelector('.li-qbadge')!.textContent!.trim()).toBe('Q1')
    expect(element.querySelector('.li-qcard--large')).toBeTruthy()
  })
})
