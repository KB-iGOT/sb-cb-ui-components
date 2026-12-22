import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog'
import { LiRespondentGroup } from '../li-respondent-groups/li-respondent-groups.component'
import { LiRespondentsDialogComponent, LiRespondentsDialogData } from './li-respondents-dialog.component'

describe('LiRespondentsDialogComponent', () => {
  let fixture: ComponentFixture<LiRespondentsDialogComponent>
  let dialogRef: { close: jest.Mock }

  function render(data: LiRespondentsDialogData): HTMLElement {
    dialogRef = { close: jest.fn() }
    TestBed.configureTestingModule({
      declarations: [LiRespondentsDialogComponent],
      providers: [
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    })
    fixture = TestBed.createComponent(LiRespondentsDialogComponent)
    fixture.detectChanges()
    return fixture.nativeElement as HTMLElement
  }

  function textOf(found: Element | null): string | null {
    return found ? (found.textContent || '').replace(/\s+/g, ' ').trim() : null
  }

  const six: LiRespondentGroup = {
    id: 'o2', kind: 'option', letter: 'B', text: 'Lyon', correct: false, count: 6,
    rows: Array.from({ length: 6 }, (_, at) => ({
      person: { userId: `u${at + 1}`, name: `Person ${at + 1}`, connected: true }, time: '1 min ago',
    })),
  }

  it('lists everyone in an option group, names only, under its letter, text and count', () => {
    const element = render({ group: six })
    expect(textOf(element.querySelector('.li-rd-letter'))).toBe('B')
    expect(textOf(element.querySelector('.li-rd-title'))).toBe('Lyon')
    expect(textOf(element.querySelector('.li-rd-count'))).toBe('6')
    const names = Array.from(element.querySelectorAll('.li-rd-row .li-rd-name')).map(textOf)
    expect(names).toEqual(['Person 1', 'Person 2', 'Person 3', 'Person 4', 'Person 5', 'Person 6'])
    expect(element.querySelector('.li-person-time, sb-uic-li-person-row, img')).toBeNull()
    expect(element.querySelector('.li-rd-letters')).toBeNull()
  })

  it('shows the Incorrect group with ✕, each name with the options chosen', () => {
    const element = render({
      group: {
        id: 'incorrect', kind: 'incorrect', text: 'Incorrect', correct: false, count: 1,
        rows: [{ person: { userId: 'u1', name: 'Asha', connected: true }, time: '', letters: 'A', verdict: false }],
      },
    })
    expect(textOf(element.querySelector('.li-rd-letter'))).toBe('✕')
    expect(element.querySelector('.li-rd-head')!.classList).toContain('li-rd-head--incorrect')
    expect(textOf(element.querySelector('.li-rd-letters'))).toBe('A')
    expect(textOf(element.querySelector('.li-rd-name'))).toBe('Asha')
    expect(element.querySelector('.li-rd-verdict')).toBeNull()
  })

  it('puts several options on the right as letters with spaces, no commas or brackets', () => {
    const element = render({
      group: {
        id: 'incorrect', kind: 'incorrect', text: 'Incorrect', correct: false, count: 1,
        rows: [{ person: { userId: 'u1', name: 'Chang', connected: true }, time: '', letters: 'A, B, D', verdict: false }],
      },
    })
    expect(textOf(element.querySelector('.li-rd-letters'))).toBe('A B D')
  })

  it('closes on Close, with the host label when given', () => {
    const element = render({
      group: six,
      labels: { closeLabel: 'Done', respondentsCorrect: 'Correct', respondentsIncorrect: 'Incorrect' },
    })
    const close = element.querySelector('.li-rd-close') as HTMLButtonElement
    expect(textOf(close)).toBe('Done')
    close.click()
    expect(dialogRef.close).toHaveBeenCalled()
  })
})
