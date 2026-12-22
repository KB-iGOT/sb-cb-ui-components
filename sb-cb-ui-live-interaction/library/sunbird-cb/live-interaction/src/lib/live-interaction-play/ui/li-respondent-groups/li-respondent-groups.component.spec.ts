import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LiRespondentGroup, LiRespondentGroupRow, LiRespondentGroupsComponent } from './li-respondent-groups.component'

function rows(count: number, extra: Partial<LiRespondentGroupRow> = {}): LiRespondentGroupRow[] {
  return Array.from({ length: count }, (_, at) => ({
    person: { userId: `u${at + 1}`, name: `Person ${at + 1}`, connected: true },
    time: 'Just now',
    ...extra,
  }))
}

function option(id: string, letter: string, text: string, count: number, correct = false): LiRespondentGroup {
  return { id, kind: 'option', letter, text, correct, count, rows: rows(count) }
}

describe('LiRespondentGroupsComponent', () => {
  let fixture: ComponentFixture<LiRespondentGroupsComponent>
  let element: HTMLElement

  function render(inputs: Record<string, any>): void {
    fixture = TestBed.createComponent(LiRespondentGroupsComponent)
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, inputs[key]))
    fixture.detectChanges()
    element = fixture.nativeElement
  }

  function textOf(found: Element | null): string | null {
    return found ? (found.textContent || '').replace(/\s+/g, ' ').trim() : null
  }

  function card(id: string): HTMLElement {
    return element.querySelector(`[data-group-id="${id}"]`) as HTMLElement
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [LiRespondentGroupsComponent],
    })
  })

  it('shows a card per option with its letter, text and count; the correct one is green', () => {
    render({ groups: [option('o1', 'A', 'Paris', 1, true), option('o2', 'B', 'Lyon', 2)] })
    const cards = element.querySelectorAll('.li-rg-card')
    expect(cards.length).toBe(2)
    expect(textOf(card('o1').querySelector('.li-rg-letter'))).toBe('A')
    expect(textOf(card('o1').querySelector('.li-rg-text'))).toBe('Paris')
    expect(textOf(card('o2').querySelector('.li-rg-count'))).toBe('2')
    expect(card('o1').classList).toContain('li-rg-card--correct')
    expect(card('o2').classList).not.toContain('li-rg-card--correct')
    expect(card('o2').querySelectorAll('.li-rg-name').length).toBe(2)
    expect(element.querySelector('.li-rg-key')).toBeNull()
  })

  it('shows names only, comma-separated: no avatar, no time', () => {
    render({ groups: [option('o2', 'B', 'Lyon', 3)] })
    expect(textOf(card('o2').querySelector('.li-rg-names'))).toBe('Person 1, Person 2, Person 3')
    expect(card('o2').querySelector('.li-person-time')).toBeNull()
    expect(card('o2').querySelector('.li-person-avatar, img, sb-uic-li-person-row')).toBeNull()
    expect(card('o2').querySelector('.li-rg-name')!.getAttribute('data-user-id')).toBe('u1')
  })

  it('shows 5 names and "+2 more" for 7, and emits the group on click', () => {
    const group = option('o2', 'B', 'Lyon', 7)
    render({ groups: [group] })
    const shownNames = Array.from(card('o2').querySelectorAll('.li-rg-name')).map(textOf)
    expect(shownNames).toEqual(['Person 1', 'Person 2', 'Person 3', 'Person 4', 'Person 5'])
    const more = card('o2').querySelector('.li-rg-more') as HTMLButtonElement
    expect(textOf(more)).toBe('+2 more')
    expect(textOf(card('o2').querySelector('.li-rg-names'))).toBe('Person 1, Person 2, Person 3, Person 4, Person 5+2 more')
    const emitted: LiRespondentGroup[] = []
    fixture.componentInstance.more.subscribe((g: LiRespondentGroup) => emitted.push(g))
    more.click()
    expect(emitted).toEqual([group])
  })

  it('has no "+N more" at 5 or fewer, and an empty option shows 0 with no names', () => {
    render({ groups: [option('o1', 'A', 'Paris', 5), option('o2', 'B', 'Lyon', 0)] })
    expect(card('o1').querySelector('.li-rg-more')).toBeNull()
    expect(textOf(card('o2').querySelector('.li-rg-count'))).toBe('0')
    expect(card('o2').querySelector('.li-rg-names')).toBeNull()
  })

  it('verdict mode: the answer key line, Correct / Incorrect headers, each name with the options chosen', () => {
    const correct: LiRespondentGroup = {
      id: 'correct', kind: 'correct', text: 'Correct', correct: true, count: 1,
      rows: rows(1, { letters: 'A, B', verdict: true }),
    }
    const incorrect: LiRespondentGroup = {
      id: 'incorrect', kind: 'incorrect', text: 'Incorrect', correct: false, count: 2,
      rows: rows(2, { letters: 'A', verdict: false }),
    }
    render({ groups: [correct, incorrect], mode: 'verdict', answerKey: ['A', 'B'] })
    expect(textOf(element.querySelector('.li-rg-key'))).toBe('Correct answer: A + B')
    expect(textOf(card('correct').querySelector('.li-rg-mark'))).toBe('✓')
    expect(textOf(card('correct').querySelector('.li-rg-text'))).toBe('Correct · 1')
    expect(textOf(card('incorrect').querySelector('.li-rg-text'))).toBe('Incorrect · 2')
    expect(card('incorrect').classList).toContain('li-rg-card--incorrect')
    expect(textOf(card('correct').querySelector('.li-rg-names'))).toBe('Person 1 (A, B)')
    expect(textOf(card('incorrect').querySelector('.li-rg-names'))).toBe('Person 1 (A), Person 2 (A)')
    expect(element.querySelector('.li-rg-verdict')).toBeNull()
  })

  describe('grid layout (Reports)', () => {
    const verdictGroups = (correctCount: number, incorrectCount: number): LiRespondentGroup[] => [
      { id: 'correct', kind: 'correct', text: 'Correct', correct: true, count: correctCount,
        rows: rows(correctCount, { letters: 'A, C', verdict: true }) },
      { id: 'incorrect', kind: 'incorrect', text: 'Incorrect', correct: false, count: incorrectCount,
        rows: rows(incorrectCount, { letters: 'A, B, D', verdict: false }) },
    ]

    it('lists one cell per person: the name left, the letters right with spaces and no brackets', () => {
      render({ groups: verdictGroups(1, 2), mode: 'verdict', layout: 'grid' })
      expect(element.querySelector('.li-rg-names')).toBeNull()
      expect(card('correct').classList).toContain('li-rg-card--grid')
      const cells = Array.from(card('incorrect').querySelectorAll('.li-rg-grid .li-rg-cell'))
      expect(cells.length).toBe(2)
      expect(textOf(cells[0].querySelector('.li-rg-cell-name'))).toBe('Person 1')
      expect(textOf(cells[0].querySelector('.li-rg-cell-letters'))).toBe('A B D')
      expect(cells[1].getAttribute('data-user-id')).toBe('u2')
      expect(textOf(card('correct').querySelector('.li-rg-cell-letters'))).toBe('A C')
      expect(card('correct').textContent).not.toContain('(')
    })

    it('shows 10 cells, then "+N more" which emits the group', () => {
      render({ groups: verdictGroups(0, 13), mode: 'verdict', layout: 'grid' })
      expect(card('incorrect').querySelectorAll('.li-rg-cell').length).toBe(10)
      const emitted: LiRespondentGroup[] = []
      fixture.componentInstance.more.subscribe(group => emitted.push(group))
      const more = card('incorrect').querySelector('button.li-rg-more') as HTMLButtonElement
      expect(textOf(more)).toBe('+3 more')
      more.click()
      expect(emitted.map(group => group.id)).toEqual(['incorrect'])
      expect(card('correct').querySelector('.li-rg-grid')).toBeNull()
    })

    it('leaves out the letters cell part when a person has no letters', () => {
      const groups = verdictGroups(1, 0)
      groups[0].rows[0].letters = undefined
      render({ groups, mode: 'verdict', layout: 'grid' })
      expect(textOf(card('correct').querySelector('.li-rg-cell-name'))).toBe('Person 1')
      expect(card('correct').querySelector('.li-rg-cell-letters')).toBeNull()
    })
  })

  it('shows option text as text, never as HTML', () => {
    render({ groups: [option('o1', 'A', '<b>bold</b>', 0)] })
    expect(card('o1').querySelector('b')).toBeNull()
    expect(textOf(card('o1').querySelector('.li-rg-text'))).toBe('<b>bold</b>')
  })
})
