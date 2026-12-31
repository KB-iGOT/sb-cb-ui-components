import { ComponentFixture, TestBed } from '@angular/core/testing'
import { Subject, of, throwError } from 'rxjs'
import { LiveInteractionPlayModule } from '../../live-interaction-play.module'
import { LiPerson, LiPlayQuestion, LiReportQuestion } from '../../models/li-play.model'
import { liPlayQuestionFrom } from '../../services/rts-adapter'
import { LI_PLAY_DEFAULT_LABELS } from '../../tokens/li-play.tokens'
import {
  LiReportAction,
  LiReportQuestionComponent,
  liReportPercentCorrect,
  liReportTypeLine,
  liReportVerdictGroups,
} from './li-report-question.component'

const options = [{ id: 'o1', text: 'Alpha' }, { id: 'o2', text: '<b>Beta</b>' }, { id: 'o3', text: 'Gamma' }]

const single = liPlayQuestionFrom({
  type: 'SINGLE', mode: 'GRADED', text: '<p>Pick <script>x()</script>one</p>', options, correctOptionIds: ['o2'],
}, 0)
const multi = liPlayQuestionFrom({ type: 'MULTI', mode: 'GRADED', text: 'Pick some', options, correctOptionIds: ['o1', 'o3'] }, 1)
const poll = liPlayQuestionFrom({ type: 'SINGLE', mode: 'POLL', text: 'Feel?', options }, 2)
const cloud = liPlayQuestionFrom({ type: 'WORD_CLOUD', text: 'A word?' }, 3)
const open = liPlayQuestionFrom({ type: 'TEXT', text: 'Why?' }, 4)

const anita: LiPerson = { userId: 'u1', name: 'Anita Sharma', connected: true, code: 'KY-31077' }
const rahul: LiPerson = { userId: 'u2', name: 'Rahul Verma', connected: true }

describe('report card helpers', () => {
  it('splits a graded multiple choice\'s respondents by verdict, with their letters in option order', () => {
    const people: LiPerson[] = [
      { userId: 'a', name: 'Server says right', connected: true, choice: ['o2'], isCorrect: true },
      { userId: 'b', name: 'Matches the key', connected: true, choice: ['o3', 'o1'] },
      { userId: 'c', name: 'Misses one', connected: true, choice: ['o1'] },
      { userId: 'd', name: 'Nothing known', connected: true },
    ]
    const groups = liReportVerdictGroups(multi, people, LI_PLAY_DEFAULT_LABELS)
    expect(groups.map(group => [group.id, group.count, group.rows.map(row => `${row.person.name} (${row.letters})`)])).toEqual([
      ['correct', 2, ['Server says right (B)', 'Matches the key (A, C)']],
      ['incorrect', 1, ['Misses one (A)']],
    ])
    expect(liReportVerdictGroups(multi, [people[3]], LI_PLAY_DEFAULT_LABELS)).toEqual([])
  })

  it('names the type with graded / poll for choice questions', () => {
    const labels = LI_PLAY_DEFAULT_LABELS
    expect([single, multi, poll, cloud, open].map(question => liReportTypeLine(question, labels))).toEqual([
      'Single choice · graded', 'Multiple choice · graded', 'Single choice · poll', 'Word cloud', 'Open-ended',
    ])
  })

  it('takes % correct from correctCount, else the correct option of a single choice, else nothing', () => {
    expect(liReportPercentCorrect(single, { questionIndex: 0, total: 8, correctCount: 6, counts: [1, 2, 5] })).toBe(75)
    expect(liReportPercentCorrect(single, { questionIndex: 0, total: 8, counts: [1, 6, 1] })).toBe(75)
    expect(liReportPercentCorrect(single, { questionIndex: 0, total: 8, counts: { o2: 2 } })).toBe(25)
    expect(liReportPercentCorrect(multi, { questionIndex: 1, total: 4, correctCount: 1 })).toBe(25)
    expect(liReportPercentCorrect(multi, { questionIndex: 1, total: 4, counts: [4, 0, 4] })).toBeNull()
    expect(liReportPercentCorrect(poll, { questionIndex: 2, total: 4, correctCount: 4, counts: [4, 0, 0] })).toBeNull()
    expect(liReportPercentCorrect(cloud, { questionIndex: 3, total: 4 })).toBeNull()
    expect(liReportPercentCorrect(single, { questionIndex: 0, total: 0, correctCount: 0 })).toBeNull()
    expect(liReportPercentCorrect(single, null)).toBeNull()
  })
})

describe('LiReportQuestionComponent', () => {
  let fixture: ComponentFixture<LiReportQuestionComponent>
  let element: HTMLElement
  let actions: LiReportAction[]
  let loader: jest.Mock

  function render(question: LiPlayQuestion, report: LiReportQuestion | null, withLoader = true): void {
    fixture = TestBed.createComponent(LiReportQuestionComponent)
    element = fixture.nativeElement
    actions = []
    fixture.componentInstance.reportAction.subscribe((action: LiReportAction) => actions.push(action))
    fixture.componentRef.setInput('question', question)
    fixture.componentRef.setInput('report', report)
    fixture.componentRef.setInput('respondentsLoader', withLoader ? loader : null)
    fixture.detectChanges()
  }

  function text(selector: string): string {
    const found = element.querySelector(selector)
    return found ? (found.textContent || '').replace(/\s+/g, ' ').trim() : ''
  }

  function all(selector: string): HTMLElement[] {
    return Array.from(element.querySelectorAll(selector)) as HTMLElement[]
  }

  function click(selector: string): void {
    (element.querySelector(selector) as HTMLElement).click()
    fixture.detectChanges()
  }

  function names(): string[] {
    return all('.li-rq-person .li-person-name').map(name => name.textContent!.trim())
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [LiveInteractionPlayModule] })
    loader = jest.fn((index: number, optionId?: string) => of(optionId === 'o2' ? [anita, rahul] : optionId ? [rahul] : [anita]))
  })

  afterEach(() => {
    if (fixture) {
      fixture.destroy()
    }
  })

  it('shows a graded single choice: purple badge, sanitized text, type line, responses, % correct and report bars', () => {
    render(single, { questionIndex: 0, total: 10, counts: [2, 7, 1] })
    expect(text('.li-rq-badge')).toBe('1')
    const question = element.querySelector('.li-rq-text') as HTMLElement
    expect(question.textContent).toBe('Pick one')
    expect(question.querySelector('script')).toBeNull()
    expect(text('.li-rq-type span')).toBe('Single choice · graded')
    expect(text('.li-rq-type mat-icon')).toBe('radio_button_checked')
    expect(text('.li-rq-responses')).toBe('10 responses')
    expect(text('.li-rq-correct')).toBe('70% correct')
    expect(element.querySelector('.li-bars--report')).toBeTruthy()
    expect(all('.li-bar').map(bar => bar.className.match(/li-bar--(correct|report)/)![1])).toEqual(['report', 'correct', 'report'])
    expect(text('.li-bar--correct .li-bar-check')).toBe('✓')
    expect(all('.li-bar-count').map(count => count.textContent!.trim())).toEqual(['2', '7', '1'])
  })

  it('shows a graded multiple choice with % correct from correctCount, and none without it', () => {
    render(multi, { questionIndex: 1, total: 4, counts: [3, 1, 2], correctCount: 1 })
    expect(text('.li-rq-type span')).toBe('Multiple choice · graded')
    expect(text('.li-rq-correct')).toBe('25% correct')
    expect(all('.li-bar--correct').length).toBe(2)
    fixture.destroy()
    render(multi, { questionIndex: 1, total: 4, counts: [3, 1, 2] })
    expect(element.querySelector('.li-rq-correct')).toBeNull()
  })

  it('shows a poll with purple bars only and no % correct', () => {
    render(poll, { questionIndex: 2, total: 1, counts: [0, 1, 0] })
    expect(text('.li-rq-type span')).toBe('Single choice · poll')
    expect(text('.li-rq-responses')).toBe('1 response')
    expect(element.querySelector('.li-rq-correct')).toBeNull()
    expect(all('.li-bar--correct').length).toBe(0)
    expect(all('.li-bar--report').length).toBe(3)
  })

  it('shows a word cloud of the top 30 words', () => {
    const words: [string, number][] = Array.from({ length: 35 }, (_item, at) => [`w${at}`, 40 - at] as [string, number])
    render(cloud, { questionIndex: 3, total: 12, words })
    expect(text('.li-rq-type span')).toBe('Word cloud')
    expect(element.querySelector('sb-uic-li-word-cloud')).toBeTruthy()
    expect(all('.li-cloud-word').length).toBe(30)
  })

  it('shows open-ended answers in three columns, as text, with the learner\'s name ("Anonymous" without one)', () => {
    render(open, {
      questionIndex: 4, total: 2,
      textAnswers: [{ text: '<b>More</b> examples', name: 'Anita Sharma' }, { text: 'Slower pace', userId: 'u2' }],
    })
    expect(text('.li-rq-type span')).toBe('Open-ended')
    const grid = element.querySelector('.li-answers') as HTMLElement
    expect(grid.style.gridTemplateColumns).toBe('repeat(3, minmax(0, 1fr))')
    expect(all('.li-answer-text').map(item => item.textContent)).toEqual(['<b>More</b> examples', 'Slower pace'])
    expect(all('.li-answer-name').map(item => item.textContent)).toEqual(['Anita Sharma', 'Anonymous'])
  })

  it('shows six open-ended answers, and the rest on View more', () => {
    const textAnswers = Array.from({ length: 9 }, (_item, at) => ({ text: `Answer ${at}`, name: `Learner ${at}` }))
    render(open, { questionIndex: 4, total: 9, textAnswers })
    expect(all('.li-answer').length).toBe(6)
    expect(text('.li-answers-more')).toContain('View more')
    click('.li-answers-more')
    expect(all('.li-answer').length).toBe(9)
    expect(text('.li-answers-more')).toContain('View less')
    click('.li-answers-more')
    expect(all('.li-answer').length).toBe(6)
  })

  it('has no Who responded for an open-ended question: each answer carries its name', () => {
    render(open, { questionIndex: 4, total: 1, textAnswers: [{ text: 'Hi', name: 'Anita Sharma' }] })
    expect(element.querySelector('.li-rq-toggle')).toBeNull()
    fixture.componentInstance.toggle()
    expect(loader).not.toHaveBeenCalled()
    expect(actions).toEqual([])
  })

  it('shows "0 responses" and "No responses" for a question that did not run, or that nobody answered', () => {
    render(single, null)
    expect(text('.li-rq-responses')).toBe('0 responses')
    expect(text('.li-rq-empty')).toBe('No responses')
    expect(element.querySelector('sb-uic-li-results')).toBeNull()
    expect(element.querySelector('.li-rq-correct')).toBeNull()
    fixture.destroy()
    render(open, { questionIndex: 4, total: 0, textAnswers: [] })
    expect(text('.li-rq-empty')).toBe('No responses')
  })

  it('hides Who responded on a card with no responses, and asks the host nothing', () => {
    render(single, { questionIndex: 0, total: 0, counts: [0, 0, 0] })
    expect(element.querySelector('.li-rq-toggle')).toBeNull()
    fixture.componentInstance.toggle()
    expect(loader).not.toHaveBeenCalled()
    expect(actions).toEqual([])
    fixture.destroy()
    render(cloud, null)
    expect(element.querySelector('.li-rq-toggle')).toBeNull()
  })

  it('hides Who responded without a respondents loader', () => {
    render(single, { questionIndex: 0, total: 1, counts: [0, 1, 0] }, false)
    expect(element.querySelector('.li-rq-toggle')).toBeNull()
  })

  describe('Who responded, choice question', () => {
    beforeEach(() => render(single, { questionIndex: 0, total: 3, counts: [1, 2, 0] }))

    it('opens on the first option: options with counts, correct green with ✓, its people with initials, name and ID', () => {
      expect(text('.li-rq-toggle span')).toBe('Who responded')
      click('.li-rq-toggle')
      expect(text('.li-rq-toggle span')).toBe('Hide respondents')
      expect(element.querySelector('.li-rq-toggle')!.getAttribute('aria-expanded')).toBe('true')
      expect(text('.li-rq-panel-hint span')).toBe('Coordinator only — tap an answer to see who chose it')
      expect(all('.li-rq-option').map(option => option.getAttribute('data-option-id'))).toEqual(['o1', 'o2', 'o3'])
      expect(all('.li-rq-option-count').map(count => count.textContent)).toEqual(['1', '2', '0'])
      expect(all('.li-rq-option--correct').map(option => option.getAttribute('data-option-id'))).toEqual(['o2'])
      expect(text('.li-rq-option--correct .li-rq-check')).toBe('✓')
      expect(all('.li-rq-option--selected').map(option => option.getAttribute('data-option-id'))).toEqual(['o1'])
      expect(loader).toHaveBeenCalledTimes(1)
      expect(loader).toHaveBeenCalledWith(0, 'o1')
      expect(names()).toEqual(['Rahul Verma'])
      expect(actions).toEqual([{ action: 'open', questionIndex: 0 }])
    })

    it('tapping an option highlights it and lists who chose it, with initials, name and ID', () => {
      click('.li-rq-toggle')
      click('.li-rq-option[data-option-id="o2"]')
      expect(all('.li-rq-option--selected').map(option => option.getAttribute('data-option-id'))).toEqual(['o2'])
      expect(element.querySelector('.li-rq-option[data-option-id="o2"]')!.getAttribute('aria-pressed')).toBe('true')
      expect(loader).toHaveBeenLastCalledWith(0, 'o2')
      expect(names()).toEqual(['Anita Sharma', 'Rahul Verma'])
      expect(all('.li-rq-person .li-person-avatar').map(avatar => avatar.textContent!.trim())).toEqual(['AS', 'RV'])
      expect(all('.li-rq-person .li-person-id').map(id => id.textContent)).toEqual(['KY-31077'])
      expect(actions).toEqual([{ action: 'open', questionIndex: 0 }, { action: 'option', questionIndex: 0, optionId: 'o2' }])
    })

    it('caches per option: going back, or closing and opening again, asks no more', () => {
      click('.li-rq-toggle')
      click('.li-rq-option[data-option-id="o2"]')
      click('.li-rq-option[data-option-id="o1"]')
      click('.li-rq-option[data-option-id="o1"]')
      click('.li-rq-toggle')
      expect(element.querySelector('.li-rq-panel')).toBeNull()
      click('.li-rq-toggle')
      expect(all('.li-rq-option--selected').map(option => option.getAttribute('data-option-id'))).toEqual(['o1'])
      expect(loader.mock.calls).toEqual([[0, 'o1'], [0, 'o2']])
      expect(actions.map(action => action.action)).toEqual(['open', 'option', 'option', 'close', 'open'])
    })

    it('says No responses for an option nobody chose', () => {
      loader.mockImplementation(() => of([]))
      click('.li-rq-toggle')
      expect(text('.li-rq-people-empty')).toBe('No responses')
    })
  })

  describe('Who responded, graded multiple choice', () => {
    const chang: LiPerson = { userId: 'u3', name: 'Chang Rippin', connected: true, choice: ['o1', 'o2', 'o3'], isCorrect: false }
    const asha: LiPerson = { userId: 'u4', name: 'Asha Rao', connected: true, choice: ['o3', 'o1'] }

    function verdict(kind: string): string {
      return text(`.li-rg-card[data-group-id="${kind}"] .li-rg-text`)
    }

    /** the grid's cells, "name | letters" each */
    function namesIn(kind: string): string {
      return all(`.li-rg-card[data-group-id="${kind}"] .li-rg-cell`).map(cell => [
        cell.querySelector('.li-rg-cell-name'), cell.querySelector('.li-rg-cell-letters'),
      ].map(part => (part?.textContent || '').trim()).join(' | ')).join(', ')
    }

    it('loads everyone who answered, with no option list, under ✓ Correct and ✕ Incorrect with the letters they chose', () => {
      loader.mockImplementation(() => of([chang, asha]))
      render(multi, { questionIndex: 1, total: 2, counts: [2, 1, 2] })
      click('.li-rq-toggle')
      expect(loader.mock.calls).toEqual([[1]])
      expect(element.querySelector('.li-rq-options')).toBeNull()
      expect(element.querySelector('.li-rq-panel-body--choice')).toBeNull()
      expect(text('.li-rq-panel-hint span')).toBe('Coordinator only — who responded and what they chose')
      expect(all('.li-rg-card').map(card => card.getAttribute('data-group-id'))).toEqual(['correct', 'incorrect'])
      expect(verdict('correct')).toBe('Correct · 1')
      expect(namesIn('correct')).toBe('Asha Rao | A C')
      expect(verdict('incorrect')).toBe('Incorrect · 1')
      expect(namesIn('incorrect')).toBe('Chang Rippin | A B C')
      expect(element.querySelector('.li-rg-names')).toBeNull()
      expect(element.querySelector('.li-rg-card--grid')).toBeTruthy()
      expect(element.querySelector('.li-rq-people-list')).toBeNull()
    })

    it('shows both groups when one is empty, and No responses when the reply has nobody', () => {
      loader.mockImplementation(() => of([chang]))
      render(multi, { questionIndex: 1, total: 1, counts: [1, 1, 1] })
      click('.li-rq-toggle')
      expect(verdict('correct')).toBe('Correct · 0')
      expect(namesIn('correct')).toBe('')
      expect(verdict('incorrect')).toBe('Incorrect · 1')
      fixture.destroy()

      loader.mockImplementation(() => of([]))
      render(multi, { questionIndex: 1, total: 1, counts: [1, 1, 1] })
      click('.li-rq-toggle')
      expect(element.querySelector('.li-rg-card')).toBeNull()
      expect(text('.li-rq-people-empty')).toBe('No responses')
    })

    it('retries the whole question after a failure', () => {
      let fail = true
      loader.mockImplementation(() => fail ? throwError(() => new Error('500')) : of([asha]))
      render(multi, { questionIndex: 1, total: 1, counts: [1, 0, 1] })
      click('.li-rq-toggle')
      expect(element.querySelector('.li-rq-people-error')).toBeTruthy()
      fail = false
      click('.li-rq-retry')
      expect(loader.mock.calls).toEqual([[1], [1]])
      expect(namesIn('correct')).toBe('Asha Rao | A C')
      expect(actions.pop()).toEqual({ action: 'retry', questionIndex: 1 })
    })

    it('opens everyone in a group from "+N more"', () => {
      const many = Array.from({ length: 12 }, (_, i): LiPerson =>
        ({ userId: `w${i}`, name: `Learner ${i}`, connected: true, choice: ['o1'], isCorrect: false }))
      loader.mockImplementation(() => of(many))
      render(multi, { questionIndex: 1, total: 12, counts: [12, 0, 0] })
      const open = jest.spyOn(fixture.componentInstance['dialog'], 'open').mockReturnValue(null as never)
      click('.li-rq-toggle')
      expect(all('.li-rg-card[data-group-id="incorrect"] .li-rg-cell').length).toBe(10)
      expect(text('.li-rg-card[data-group-id="incorrect"] .li-rg-more')).toBe('+2 more')
      click('.li-rg-card[data-group-id="incorrect"] .li-rg-more')
      expect(open).toHaveBeenCalledTimes(1)
      const data = open.mock.calls[0][1]!.data as { group: { id: string, rows: unknown[] } }
      expect(data.group.id).toBe('incorrect')
      expect(data.group.rows.length).toBe(12)
    })

    it('keeps the option list and plain list for a multiple choice poll', () => {
      const pollMulti = liPlayQuestionFrom({ type: 'MULTI', mode: 'POLL', text: 'Pick', options }, 5)
      render(pollMulti, { questionIndex: 5, total: 1, counts: [1, 0, 0] })
      click('.li-rq-toggle')
      expect(loader).toHaveBeenCalledWith(5, 'o1')
      expect(all('.li-rq-option').length).toBe(3)
      expect(text('.li-rq-panel-hint span')).toBe('Coordinator only — tap an answer to see who chose it')
      expect(element.querySelector('.li-rg-card')).toBeNull()
      expect(names()).toEqual(['Rahul Verma'])
    })
  })

  it('shows each request\'s own loading state', () => {
    const replies: Record<string, Subject<LiPerson[]>> = { o1: new Subject(), o2: new Subject() }
    loader.mockImplementation((_index: number, optionId: string) => replies[optionId])
    render(single, { questionIndex: 0, total: 3, counts: [1, 2, 0] })
    click('.li-rq-toggle')
    expect(text('.li-rq-people-loading')).toBe('Loading respondents…')
    click('.li-rq-option[data-option-id="o2"]')
    replies['o2'].next([anita])
    fixture.detectChanges()
    expect(names()).toEqual(['Anita Sharma'])
    click('.li-rq-option[data-option-id="o1"]')
    expect(text('.li-rq-people-loading')).toBe('Loading respondents…')
    replies['o1'].next([rahul])
    fixture.detectChanges()
    expect(names()).toEqual(['Rahul Verma'])
  })

  it('shows a load error with Retry, which loads that option again', () => {
    let fail = true
    loader.mockImplementation(() => fail ? throwError(() => new Error('500')) : of([rahul]))
    render(single, { questionIndex: 0, total: 3, counts: [1, 2, 0] })
    click('.li-rq-toggle')
    expect(text('.li-rq-people-error span')).toBe('Couldn\'t load who responded')
    expect(text('.li-rq-retry')).toBe('Retry')
    // tapping the option again does not retry by itself
    click('.li-rq-option[data-option-id="o2"]')
    click('.li-rq-option[data-option-id="o1"]')
    expect(loader.mock.calls).toEqual([[0, 'o1'], [0, 'o2']])
    fail = false
    click('.li-rq-retry')
    expect(loader.mock.calls).toEqual([[0, 'o1'], [0, 'o2'], [0, 'o1']])
    expect(names()).toEqual(['Rahul Verma'])
    expect(actions.pop()).toEqual({ action: 'retry', questionIndex: 0, optionId: 'o1' })
  })

  it('treats a loader that throws as an error', () => {
    loader.mockImplementation(() => {
      throw new Error('boom')
    })
    render(poll, { questionIndex: 2, total: 1, counts: [0, 1, 0] })
    click('.li-rq-toggle')
    expect(element.querySelector('.li-rq-people-error')).toBeTruthy()
  })

  it('lists everyone who responded for a word cloud, with no options column', () => {
    render(cloud, { questionIndex: 3, total: 1, words: [['design', 1]] })
    click('.li-rq-toggle')
    expect(element.querySelector('.li-rq-options')).toBeNull()
    expect(loader.mock.calls).toEqual([[3]])
    expect(names()).toEqual(['Anita Sharma'])
    fixture.destroy()

    loader.mockClear()
    loader.mockImplementation(() => of([]))
    render(cloud, { questionIndex: 3, total: 1 })
    click('.li-rq-toggle')
    expect(loader.mock.calls).toEqual([[3]])
    expect(text('.li-rq-people-empty')).toBe('No responses')
    let failed = false
    loader.mockImplementation(() => failed ? of([anita]) : throwError(() => new Error('x')))
    fixture.destroy()
    render(cloud, { questionIndex: 3, total: 1 })
    click('.li-rq-toggle')
    expect(element.querySelector('.li-rq-people-error')).toBeTruthy()
    failed = true
    click('.li-rq-retry')
    expect(names()).toEqual(['Anita Sharma'])
    expect(actions.pop()).toEqual({ action: 'retry', questionIndex: 3 })
  })

  it('shows each person\'s words, as text, in a word cloud\'s Who responded', () => {
    loader.mockImplementation(() => of([{ ...anita, words: ['good', '<b>calm</b>'] }, rahul]))
    render(cloud, { questionIndex: 3, total: 2, words: [['good', 1]] })
    click('.li-rq-toggle')
    const rows = all('.li-rq-person')
    expect(Array.from(rows[0].querySelectorAll('.li-rq-word')).map(word => word.textContent)).toEqual(['good', '<b>calm</b>'])
    expect(rows[1].querySelector('.li-rq-words')).toBeNull()
  })

  it('shows no words on a choice question\'s people', () => {
    loader.mockImplementation(() => of([{ ...anita, words: ['good'] }]))
    render(single, { questionIndex: 0, total: 1, counts: [1, 0, 0] })
    click('.li-rq-toggle')
    expect(names()).toEqual(['Anita Sharma'])
    expect(element.querySelector('.li-rq-words')).toBeNull()
  })

  it('drops a pending request when destroyed', () => {
    const reply = new Subject<LiPerson[]>()
    loader.mockImplementation(() => reply)
    render(single, { questionIndex: 0, total: 1, counts: [1, 0, 0] })
    click('.li-rq-toggle')
    expect(reply.observers.length).toBe(1)
    fixture.destroy()
    expect(reply.observers.length).toBe(0)
  })
})
