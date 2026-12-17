import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LiStatusPillComponent, LiStatusPillKind } from './li-status-pill.component'

describe('LiStatusPillComponent', () => {
  let fixture: ComponentFixture<LiStatusPillComponent>

  function render(kind: LiStatusPillKind, extra: { label?: string, count?: number } = {}): HTMLElement {
    fixture = TestBed.createComponent(LiStatusPillComponent)
    fixture.componentRef.setInput('kind', kind)
    if (extra.label !== undefined) {
      fixture.componentRef.setInput('label', extra.label)
    }
    if (extra.count !== undefined) {
      fixture.componentRef.setInput('count', extra.count)
    }
    fixture.detectChanges()
    return fixture.nativeElement.querySelector('.li-pill') as HTMLElement
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [LiStatusPillComponent] })
  })

  it.each([
    ['live', 'Live'], ['paused', 'Paused'], ['ended', 'Ended'], ['completed', 'Completed'],
    ['showing', 'Currently Showing'], ['joined', 'Joined'], ['left', 'Left'], ['waiting', 'Not started'],
  ] as [LiStatusPillKind, string][])('shows %s as "%s" with its colour class', (kind, text) => {
    const pill = render(kind)
    expect(pill.textContent!.trim()).toBe(text)
    expect(pill.classList).toContain(`li-pill--${kind}`)
  })

  it('shows "N responded" with a dot', () => {
    const pill = render('responded', { count: 34 })
    expect(pill.textContent!.trim()).toBe('34 responded')
    expect(pill.querySelector('.li-pill-dot')).toBeTruthy()
  })

  it('takes a host label', () => {
    expect(render('joined', { label: 'Beigetreten' }).textContent!.trim()).toBe('Beigetreten')
  })

  it('has a dot only for live states', () => {
    expect(render('left').querySelector('.li-pill-dot')).toBeNull()
    expect(render('live').querySelector('.li-pill-dot')).toBeTruthy()
  })
})
