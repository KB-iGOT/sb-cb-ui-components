import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog'
import { NO_ERRORS_SCHEMA } from '@angular/core'

import { AiDuplicateQuestionsModalComponent, IAiDuplicateQuestionsModalData } from './ai-duplicate-questions-modal.component'

describe('AiDuplicateQuestionsModalComponent', () => {
  let fixture: ComponentFixture<AiDuplicateQuestionsModalComponent>
  const close = jest.fn()

  function render(data: IAiDuplicateQuestionsModalData): HTMLElement {
    TestBed.configureTestingModule({
      declarations: [AiDuplicateQuestionsModalComponent],
      providers: [
        { provide: MatDialogRef, useValue: { close } },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    fixture = TestBed.createComponent(AiDuplicateQuestionsModalComponent)
    fixture.detectChanges()
    return fixture.nativeElement
  }

  it('should list each question already added with its type, and how many are being added', () => {
    const element = render({
      questions: [{ text: 'Question 1', qType: 'MCQ-SCA' }, { text: 'The capital is ____', qType: 'FTB' }],
      addedCount: 3,
    })

    const rows = Array.from(element.querySelectorAll('.question-row')).map(row => [
      row.querySelector('.question-text')!.textContent!.trim(), row.querySelector('.type-tag')!.textContent!.trim(),
    ])
    expect(rows).toEqual([['Question 1', 'Single Selection MCQ'], ['The capital is ____', 'Fill in the Blanks']])
    expect(element.querySelector('.modal-subtitle')!.textContent)
      .toContain('2 generated questions are already in this assessment, so they were not added again.')
    expect(element.querySelector('.foot-msg')!.textContent).toContain('3 new questions are being added.')
  })

  it('should say when nothing new was added', () => {
    const element = render({ questions: [{ text: 'Question 1', qType: 'MTF' }], addedCount: 0 })

    expect(element.querySelector('.modal-subtitle')!.textContent)
      .toContain('1 generated question is already in this assessment, so it was not added again.')
    expect(element.querySelector('.foot-msg')!.textContent).toContain('No new questions were added.')
  })
})
