import { Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LiAnswerValue } from '../../models/li-learner.model'
import { LiPlayQuestion } from '../../models/li-play.model'
import { liPlayQuestionFromPush } from '../../services/rts-adapter'
import { LiAnswerInputComponent, LiAnswerInputMode } from './li-answer-input.component'

function question(type: string, extra: any = {}): LiPlayQuestion {
  return liPlayQuestionFromPush({ pushId: 'p', questionId: 'Q1', type: type as any, text: 'Q', answersOpen: true, ...extra }) as LiPlayQuestion
}

@Component({
  template: `<sb-uic-li-answer-input [question]="question" [pushId]="pushId" [mode]="mode" [disabled]="disabled"
    [sending]="sending" [value]="value" [correctIds]="correctIds" (submitted)="sent.push($event)"></sb-uic-li-answer-input>`,
  standalone: false,
})
class HostComponent {
  question: LiPlayQuestion | null = question('SINGLE', { options: ['Red', 'Green', 'Blue'] })
  pushId: string | null = 'push-1'
  mode: LiAnswerInputMode = 'answer'
  disabled = false
  sending = false
  value: LiAnswerValue | null = null
  correctIds: string[] | null = null
  sent: LiAnswerValue[] = []
}

describe('LiAnswerInputComponent', () => {
  let fixture: ComponentFixture<HostComponent>
  let host: HostComponent
  let element: HTMLElement

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [HostComponent, LiAnswerInputComponent] })
    fixture = TestBed.createComponent(HostComponent)
    host = fixture.componentInstance
    element = fixture.nativeElement
    fixture.detectChanges()
  })

  const all = (selector: string) => Array.from(element.querySelectorAll(selector)) as HTMLElement[]
  const one = (selector: string) => element.querySelector(selector) as HTMLElement
  const submitButton = () => one('.li-answer-submit') as HTMLButtonElement
  const text = (selector: string) => (one(selector).textContent || '').replace(/\s+/g, ' ').trim()

  function set(change: Partial<HostComponent>): void {
    Object.assign(host, change)
    fixture.detectChanges()
  }

  function type(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
    input.value = value
    input.dispatchEvent(new Event('input'))
    fixture.detectChanges()
  }

  function key(input: HTMLElement, name: string): void {
    input.dispatchEvent(new KeyboardEvent('keydown', { key: name, cancelable: true }))
    fixture.detectChanges()
  }

  describe('Single choice', () => {
    it('shows radios with "Choose one"; Submit waits for a pick, then sends it', () => {
      expect(text('legend')).toBe('Choose one answer')
      const radios = all('input[type=radio]') as HTMLInputElement[]
      expect(radios).toHaveLength(3)
      expect(new Set(radios.map(radio => radio.name)).size).toBe(1)
      expect(submitButton().disabled).toBe(true)
      radios[1].click()
      fixture.detectChanges()
      expect(one('.li-answer-option--on').textContent).toContain('Green')
      radios[2].click()
      fixture.detectChanges()
      submitButton().click()
      expect(host.sent).toEqual([{ choice: ['2'] }])
    })
  })

  describe('Multiple choice', () => {
    beforeEach(() => set({ question: question('MULTI', { options: ['A', 'B', 'C'] }) }))

    it('shows checkboxes with "Choose all that apply" and sends every pick', () => {
      expect(text('legend')).toBe('Choose all that apply')
      const boxes = all('input[type=checkbox]') as HTMLInputElement[]
      boxes[0].click()
      boxes[2].click()
      boxes[0].click()
      boxes[1].click()
      fixture.detectChanges()
      submitButton().click()
      expect(host.sent).toEqual([{ choice: ['2', '1'] }])
    })
  })

  it('shows option images in the form and in review, with alt text', () => {
    const imageQuestion = question('SINGLE', { options: [
      { id: 'o1', text: 'Cat', imageUrl: 'https://cdn.example.net/cat.png' },
      { id: 'o2', text: '', imageUrl: 'https://cdn.example.net/dog.png' },
    ] })
    set({ question: imageQuestion })
    let images = all('.li-option-img') as HTMLImageElement[]
    expect(images.map(image => image.getAttribute('alt'))).toEqual(['Cat', 'Option 2'])
    set({ mode: 'review', value: { choice: ['o2'] } })
    images = all('.li-option-img') as HTMLImageElement[]
    expect(images.map(image => image.getAttribute('src'))).toEqual(['https://cdn.example.net/cat.png', 'https://cdn.example.net/dog.png'])
  })

  it('opens an option image in full view on click, without picking the option', () => {
    set({ question: question('SINGLE', { options: [
      { id: 'o1', text: 'Cat', imageUrl: 'https://cdn.example.net/cat.png' },
      { id: 'o2', text: 'Dog' },
    ] }) })
    const image = one('.li-option-img') as HTMLImageElement
    image.click()
    fixture.detectChanges()
    const radio = all('input[type="radio"]')[0] as HTMLInputElement
    expect(radio.checked).toBe(false)
    expect(submitButton().disabled).toBe(true)
    const lightbox = document.querySelector('.sb-uic-li-image-lightbox')
    expect(lightbox).not.toBeNull()
    expect((lightbox!.querySelector('img') as HTMLImageElement).getAttribute('src')).toBe('https://cdn.example.net/cat.png')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(document.querySelector('.sb-uic-li-image-lightbox')).toBeNull()
  })

  it('still picks the option when its text is clicked', () => {
    set({ question: question('SINGLE', { options: [{ id: 'o1', text: 'Cat', imageUrl: 'https://cdn.example.net/cat.png' }, { id: 'o2', text: 'Dog' }] }) })
    all('.li-answer-option')[0].click()
    fixture.detectChanges()
    expect((all('input[type="radio"]')[0] as HTMLInputElement).checked).toBe(true)
    expect(document.querySelector('.sb-uic-li-image-lightbox')).toBeNull()
  })

  it('renders option text sanitized', () => {
    set({ question: question('SINGLE', { options: ['<b>Bold</b><script>x()</script>', 'B'] }) })
    const first = all('.li-answer-option-text')[0]
    expect(first.querySelector('b')!.textContent).toBe('Bold')
    expect(first.querySelector('script')).toBeNull()
  })

  describe('Word cloud', () => {
    let input: HTMLInputElement

    beforeEach(() => {
      set({ question: question('WORD_CLOUD', { maxChars: 12 }) })
      input = one('.li-answer-word-row input') as HTMLInputElement
    })

    it('sends one word; the hint says one word, no spaces', () => {
      expect(text('.li-answer-hint[id]')).toBe('One word, no spaces, up to 12 characters')
      expect(submitButton().disabled).toBe(true)
      type(input, 'trust')
      expect(submitButton().disabled).toBe(false)
      submitButton().click()
      expect(host.sent).toEqual([{ words: ['trust'] }])
    })

    it('two words show the error and keep Submit off', () => {
      type(input, 'trust care')
      expect(text('.li-answer-error')).toBe('Enter only one word, without spaces')
      expect(input.getAttribute('aria-invalid')).toBe('true')
      expect(input.classList).toContain('li-answer-field--invalid')
      expect(one('.li-answer-hint[id]')).toBeNull()
      expect(submitButton().disabled).toBe(true)
      key(input, 'Enter')
      expect(host.sent).toEqual([])
    })

    it('a space before or after the word is not allowed either', () => {
      type(input, 'trust ')
      expect(submitButton().disabled).toBe(true)
      type(input, ' trust')
      expect(submitButton().disabled).toBe(true)
      type(input, 'trust')
      expect(one('.li-answer-error')).toBeNull()
      expect(input.getAttribute('aria-invalid')).toBeNull()
      expect(submitButton().disabled).toBe(false)
    })

    it('Enter submits a valid word', () => {
      type(input, 'care')
      key(input, 'Enter')
      expect(host.sent).toEqual([{ words: ['care'] }])
    })

    it('keeps the word within maxChars', () => {
      expect(input.getAttribute('maxlength')).toBe('12')
      type(input, 'accountability')
      expect(input.value).toBe('accountabili')
    })
  })

  describe('Open-ended', () => {
    let area: HTMLTextAreaElement

    beforeEach(() => {
      set({ question: question('TEXT', { maxChars: 10 }) })
      area = one('textarea') as HTMLTextAreaElement
    })

    it('counts characters against maxChars and sends the text', () => {
      expect(text('.li-answer-count')).toBe('0/10')
      type(area, 'Hello')
      expect(text('.li-answer-count')).toBe('5/10')
      submitButton().click()
      expect(host.sent).toEqual([{ text: 'Hello' }])
    })

    it('cuts a paste at maxChars, and blank text cannot be sent', () => {
      type(area, 'abcdefghijklmnop')
      expect(text('.li-answer-count')).toBe('10/10')
      type(area, '   ')
      expect(submitButton().disabled).toBe(true)
    })

    it('a 300-character limit: the textarea allows 300 and the counter reads /300', () => {
      set({ question: question('TEXT', { maxChars: 300 }), pushId: 'push-300' })
      area = one('textarea') as HTMLTextAreaElement
      expect(area.getAttribute('maxlength')).toBe('300')
      expect(text('.li-answer-count')).toBe('0/300')
      type(area, 'a'.repeat(300))
      expect(text('.li-answer-count')).toBe('300/300')
      expect(submitButton().disabled).toBe(false)
    })
  })

  describe('disabled and sending', () => {
    it('disabled turns every input and Submit off', () => {
      ;(all('input[type=radio]')[0] as HTMLInputElement).click()
      set({ disabled: true })
      expect((all('input[type=radio]') as HTMLInputElement[]).every(radio => radio.disabled)).toBe(true)
      expect(submitButton().disabled).toBe(true)
      submitButton().click()
      expect(host.sent).toEqual([])
    })

    it('sending shows "Sending…" with Submit off', () => {
      ;(all('input[type=radio]')[0] as HTMLInputElement).click()
      set({ sending: true })
      expect(text('.li-answer-submit')).toBe('Sending…')
      expect(submitButton().disabled).toBe(true)
    })
  })

  it('a new push empties the form, even for the same question', () => {
    ;(all('input[type=radio]')[0] as HTMLInputElement).click()
    fixture.detectChanges()
    expect(all('.li-answer-option--on')).toHaveLength(1)
    set({ pushId: 'push-2' })
    expect(all('.li-answer-option--on')).toHaveLength(0)
    expect(submitButton().disabled).toBe(true)
  })

  describe('review', () => {
    it('shows my choice read-only, with no Submit', () => {
      set({ mode: 'review', value: { choice: ['1'] } })
      expect(all('input')).toHaveLength(0)
      expect(one('.li-answer-submit')).toBeNull()
      const mine = one('.li-answer-option--on')
      expect(mine.textContent).toContain('Green')
      expect(mine.textContent).toContain('Your answer')
    })

    it('after the reveal marks the correct option and a wrong pick', () => {
      set({ mode: 'review', value: { choice: ['0'] }, correctIds: ['1'] })
      const rows = all('.li-answer-option')
      expect(rows[0].classList).toContain('li-answer-option--wrong')
      expect(rows[0].textContent).toContain('Not correct')
      expect(rows[1].classList).toContain('li-answer-option--correct')
      expect(rows[1].textContent).toContain('Correct answer')
      expect(rows[2].className).not.toMatch(/correct|wrong/)
    })

    it('a right pick is marked correct and mine, not wrong', () => {
      set({ mode: 'review', value: { choice: ['1'] }, correctIds: ['1'] })
      const row = all('.li-answer-option')[1]
      expect(row.classList).toContain('li-answer-option--correct')
      expect(row.classList).toContain('li-answer-option--on')
      expect(row.classList).not.toContain('li-answer-option--wrong')
    })

    it('shows my words as chips', () => {
      set({ question: question('WORD_CLOUD'), mode: 'review', value: { words: ['trust', 'care'] } })
      expect(all('.li-answer-chip--review').map(chip => chip.textContent!.trim())).toEqual(['trust', 'care'])
    })

    it('shows my text as text, never as HTML', () => {
      set({ question: question('TEXT'), mode: 'review', value: { text: '<img src=x onerror=alert(1)>hi' } })
      const shown = one('.li-answer-review-text')
      expect(shown.querySelector('img')).toBeNull()
      expect(shown.textContent).toBe('<img src=x onerror=alert(1)>hi')
    })
  })
})
