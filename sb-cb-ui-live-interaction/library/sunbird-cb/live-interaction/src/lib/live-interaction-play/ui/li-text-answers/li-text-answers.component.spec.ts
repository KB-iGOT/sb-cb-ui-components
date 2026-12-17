import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LiTextAnswersComponent } from './li-text-answers.component'

describe('LiTextAnswersComponent', () => {
  let fixture: ComponentFixture<LiTextAnswersComponent>

  function render(inputs: Partial<LiTextAnswersComponent>): HTMLElement {
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, (inputs as any)[key]))
    fixture.detectChanges()
    return fixture.nativeElement
  }

  function cards(): string[] {
    return (Array.from(fixture.nativeElement.querySelectorAll('.li-answer')) as HTMLElement[])
      .map(card => (Array.from(card.querySelectorAll('p')) as HTMLElement[])
        .map(line => line.textContent!.replace(/\s+/g, ' ').trim()).join(' '))
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [LiTextAnswersComponent] })
    fixture = TestBed.createComponent(LiTextAnswersComponent)
  })

  it('shows each answer with name and time, in the order given (newest first)', () => {
    render({ items: [{ text: 'Second', name: 'Rahul', at: '00:02 ago' }, { text: 'First', name: 'Anita', at: '00:10 ago' }] })
    expect(cards()).toEqual(['Second Rahul · 00:02 ago', 'First Anita · 00:10 ago'])
  })

  it('shows learner text as text, never as HTML', () => {
    const element = render({ items: [{ text: '<img src=x onerror=alert(1)><b>hi</b>', name: '<i>Eve</i>' }] })
    expect(element.querySelector('img')).toBeNull()
    expect(element.querySelector('b')).toBeNull()
    expect(element.querySelector('.li-answer-text')!.textContent).toBe('<img src=x onerror=alert(1)><b>hi</b>')
    expect(element.querySelector('.li-answer-name')!.textContent).toBe('<i>Eve</i>')
  })

  it('hides names (stage), showing "Anonymous" when asked', () => {
    render({ items: [{ text: 'Hi', name: 'Anita', at: 'just now' }], showNames: false })
    expect(cards()).toEqual(['Hi just now'])
    render({ anonymousLabel: 'Anonymous' })
    expect(cards()).toEqual(['Hi Anonymous · just now'])
  })

  it('lays out 1 to 3 columns', () => {
    const element = render({ items: [{ text: 'a' }], columns: 3 })
    expect((element.querySelector('.li-answers') as HTMLElement).style.gridTemplateColumns).toBe('repeat(3, minmax(0, 1fr))')
    render({ columns: 9 })
    expect((element.querySelector('.li-answers') as HTMLElement).style.gridTemplateColumns).toBe('repeat(3, minmax(0, 1fr))')
  })

  it('keeps the existing cards when a newer one arrives at the top', () => {
    render({ items: [{ text: 'one' }] })
    const first = fixture.nativeElement.querySelector('.li-answer')
    render({ items: [{ text: 'two' }, { text: 'one' }] })
    const now = Array.from(fixture.nativeElement.querySelectorAll('.li-answer'))
    expect(now[1]).toBe(first)
  })

  it('shows the first {limit} cards, then all on View more and back on View less', () => {
    const items = Array.from({ length: 8 }, (_item, at) => ({ text: `a${at}` }))
    const element = render({ items, limit: 6, viewMoreLabel: 'View more', viewLessLabel: 'View less' })
    const button = () => element.querySelector('.li-answers-more') as HTMLButtonElement | null
    expect(cards()).toEqual(['a0', 'a1', 'a2', 'a3', 'a4', 'a5'])
    expect(button()!.textContent).toContain('View more')
    expect(button()!.getAttribute('aria-expanded')).toBe('false')
    button()!.click()
    fixture.detectChanges()
    expect(cards().length).toBe(8)
    expect(button()!.textContent).toContain('View less')
    expect(button()!.getAttribute('aria-expanded')).toBe('true')
    button()!.click()
    fixture.detectChanges()
    expect(cards().length).toBe(6)
  })

  it('has no View more at or under the limit, or without a limit', () => {
    const items = Array.from({ length: 6 }, (_item, at) => ({ text: `a${at}` }))
    const element = render({ items, limit: 6, viewMoreLabel: 'View more', viewLessLabel: 'View less' })
    expect(cards().length).toBe(6)
    expect(element.querySelector('.li-answers-more')).toBeNull()
    render({ items: [...items, { text: 'a6' }], limit: null })
    expect(cards().length).toBe(7)
    expect(element.querySelector('.li-answers-more')).toBeNull()
  })

  it('shows the empty text with no answers', () => {
    render({ items: [], emptyLabel: 'No responses yet' })
    expect(fixture.nativeElement.querySelector('.li-answers-empty').textContent.trim()).toBe('No responses yet')
  })
})
