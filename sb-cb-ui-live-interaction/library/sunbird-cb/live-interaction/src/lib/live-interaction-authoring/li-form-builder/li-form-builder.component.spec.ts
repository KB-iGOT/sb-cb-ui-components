import { ComponentFixture, TestBed } from '@angular/core/testing'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { By } from '@angular/platform-browser'
import { SimpleChange } from '@angular/core'
import { CdkDropList } from '@angular/cdk/drag-drop'
import { Observable, Subject, of } from 'rxjs'
import { LiveInteractionAuthoringModule } from '../live-interaction-authoring.module'
import { LiFormSaved, LiFormValue } from '../models/live-interaction.model'
import { LiveInteractionApiError, LiveInteractionService } from '../services/live-interaction.service'
import { LiImageUploadService } from '../services/li-image-upload.service'
import { LiFormBuilderComponent, liSaveErrorMessage, withCopySuffix } from './li-form-builder.component'

/** An observable that fails with the error; this repo's rxjs has no throwError(factory) */
function failWith(error: any): Observable<never> {
  return new Observable<never>(subscriber => subscriber.error(error))
}

describe('LiFormBuilderComponent', () => {
  let fixture: ComponentFixture<LiFormBuilderComponent>
  let component: LiFormBuilderComponent
  let service: { createGroup: jest.Mock, updateGroup: jest.Mock, searchGroups: jest.Mock }

  const savedForm: LiFormValue = {
    title: 'Warm up',
    description: 'kept as is',
    updatedOn: '2026-11-20T10:00:00Z',
    questions: [
      { type: 'SINGLE', mode: 'GRADED', text: 'Q1', options: [{ id: 'o1', text: 'A' }, { id: 'o2', text: 'B' }], correctOptionIds: ['o2'] },
      { type: 'WORD_CLOUD', text: 'One word', maxChars: 20 },
    ],
  }

  function setInputs(inputs: Partial<LiFormBuilderComponent>) {
    const changes: Record<string, SimpleChange> = {}
    Object.keys(inputs).forEach(key => {
      (component as any)[key] = (inputs as any)[key]
      changes[key] = new SimpleChange(undefined, (inputs as any)[key], true)
    })
    component.ngOnChanges(changes)
    fixture.detectChanges()
  }

  /** fills the empty new form so it can be added */
  function fillNewForm() {
    component.title = 'Day quiz'
    const question = component.questions[0]
    question.text = '<p>Pick one</p>'
    question.options[0].text = '<p>A</p>'
    question.options[1].text = '<p>B</p>'
    question.correctOptionIds = ['o1']
    fixture.detectChanges()
  }

  function button(label: string): HTMLButtonElement {
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[]
    return buttons.find(b => (b.textContent || '').trim().endsWith(label)) as HTMLButtonElement
  }

  beforeEach(() => {
    service = { createGroup: jest.fn(), updateGroup: jest.fn(), searchGroups: jest.fn() }
    TestBed.configureTestingModule({
      imports: [LiveInteractionAuthoringModule, NoopAnimationsModule],
      providers: [
        { provide: LiveInteractionService, useValue: service },
        { provide: LiImageUploadService, useValue: { check: () => '', upload: jest.fn() } },
      ],
    })
    fixture = TestBed.createComponent(LiFormBuilderComponent)
    component = fixture.componentInstance
    setInputs({ programId: 'do_program', sessionId: 'do_session' })
  })

  it('starts with one empty Single Choice question and Add disabled', () => {
    expect(component.questions.length).toBe(1)
    expect(component.questions[0].type).toBe('SINGLE')
    expect(component.canSubmit).toBe(false)
    expect(button('Add').disabled).toBe(true)
    expect(fixture.nativeElement.querySelectorAll('sb-uic-li-question-editor').length).toBe(1)
  })

  it('enables Add once the title and every question are complete', () => {
    fillNewForm()
    expect(component.canSubmit).toBe(true)
    expect(button('Add').disabled).toBe(false)

    component.title = '   '
    expect(component.canSubmit).toBe(false)
  })

  it('stays disabled without a programId or, for a new form, a sessionId', () => {
    fillNewForm()
    component.sessionId = ''
    expect(component.canSubmit).toBe(false)
    component.sessionId = 'do_session'
    component.programId = ''
    expect(component.canSubmit).toBe(false)
  })

  it('adds questions up to 10 and keeps at least 1', () => {
    for (let i = 0; i < 12; i++) {
      component.addQuestion()
    }
    expect(component.questions.length).toBe(10)
    fixture.detectChanges()
    expect(button('Add Questions')).toBeUndefined()
    expect(fixture.nativeElement.textContent).toContain('A form can have at most 10 questions')

    while (component.questions.length > 1) {
      component.removeQuestion(0)
    }
    component.removeQuestion(0)
    expect(component.questions.length).toBe(1)
  })

  describe('question accordion', () => {
    const toggles = () => Array.from(fixture.nativeElement.querySelectorAll('.li-question-toggle')) as HTMLButtonElement[]
    const openStates = () => toggles().map(toggle => toggle.getAttribute('aria-expanded'))
    const texts = () => component.questions.map(question => question.text)
    const handles = () => Array.from(fixture.nativeElement.querySelectorAll('.li-question-handle')) as HTMLButtonElement[]

    function addQuestions(...questionTexts: string[]) {
      component.questions[0].text = questionTexts[0]
      questionTexts.slice(1).forEach(text => {
        component.addQuestion()
        component.questions[component.questions.length - 1].text = text
      })
      fixture.detectChanges()
    }

    it('opens the added question with its elements and collapses the one above', () => {
      expect(openStates()).toEqual(['true'])
      button('Add Questions').click()
      fixture.detectChanges()

      expect(openStates()).toEqual(['false', 'true'])
      const bodies = fixture.nativeElement.querySelectorAll('.li-question-body')
      expect(bodies[0].hidden).toBe(true)
      expect(bodies[1].hidden).toBe(false)
      expect(bodies[1].querySelector('.li-question-type')).toBeTruthy()
      expect(bodies[1].querySelector('sb-uic-li-option-list')).toBeTruthy()
    })

    it('numbers the cards and shows type and text on a collapsed one', () => {
      addQuestions('First', 'Second')
      expect(toggles()[0].textContent).toContain('Question 1')
      expect(toggles()[0].textContent).toContain('Single Choice')
      expect(toggles()[0].textContent).toContain('First')
      expect(toggles()[0].textContent).toContain('Incomplete')
      expect(toggles()[1].textContent).toContain('Question 2')
      expect(toggles()[1].textContent).not.toContain('Second')
    })

    it('opens one card at a time, and keeps a collapsed body in the page', () => {
      addQuestions('First', 'Second')
      const secondBody = fixture.nativeElement.querySelectorAll('.li-question-type')[1]
      toggles()[0].click()
      fixture.detectChanges()
      expect(openStates()).toEqual(['true', 'false'])
      expect(fixture.nativeElement.querySelectorAll('.li-question-type')[1]).toBe(secondBody)
      toggles()[0].click()
      fixture.detectChanges()
      expect(openStates()).toEqual(['false', 'false'])
    })

    it('reorders on drop, keeping the open question open, and saves in the new order', () => {
      service.createGroup.mockReturnValue(of({ groupId: 'g1', questionCount: 3 }))
      addQuestions('First', 'Second', 'Third')
      const openKey = component.openKey
      component.saveError = 'Question 3: wrong'
      const list = fixture.debugElement.query(By.directive(CdkDropList))
      list.triggerEventHandler('cdkDropListDropped', { previousIndex: 2, currentIndex: 0 })
      fixture.detectChanges()

      expect(texts()).toEqual(['Third', 'First', 'Second'])
      expect(component.openKey).toBe(openKey)
      expect(openStates()).toEqual(['true', 'false', 'false'])
      expect(component.saveError).toBe('')

      component.title = 'Day quiz'
      component.questions.forEach(question => {
        question.options[0].text = 'A'
        question.options[1].text = 'B'
        question.correctOptionIds = [question.options[0].id]
      })
      component.submit()
      expect(service.createGroup.mock.calls[0][0].questions.map((q: any) => q.text)).toEqual(['Third', 'First', 'Second'])
    })

    it('moves a question with the arrow keys on its handle, within the list', () => {
      addQuestions('First', 'Second')
      handles()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }))
      expect(texts()).toEqual(['First', 'Second'])
      handles()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
      expect(texts()).toEqual(['Second', 'First'])
    })

    it('opens a neighbour when the open question is deleted', () => {
      addQuestions('First', 'Second', 'Third')
      component.removeQuestion(2)
      expect(component.openKey).toBe(component.questions[1].key)
      component.removeQuestion(0)
      expect(component.openKey).toBe(component.questions[0].key)
    })

    it('makes the elements of a saved question only when it is first opened', () => {
      setInputs({ groupId: 'g1', form: savedForm })
      const bodies = fixture.nativeElement.querySelectorAll('.li-question-body')
      expect(bodies[0].children.length).toBeGreaterThan(0)
      expect(bodies[1].children.length).toBe(0)
      toggles()[1].click()
      fixture.detectChanges()
      expect(bodies[1].children.length).toBeGreaterThan(0)
      expect(bodies[0].children.length).toBeGreaterThan(0)
    })

    it('has no handle for a single question or a read-only form, whose cards still open', () => {
      expect(handles().length).toBe(0)
      setInputs({ groupId: 'g1', form: savedForm, disabled: true })
      expect(handles().length).toBe(0)
      component.moveQuestion(0, 1)
      expect(texts()).toEqual(['Q1', 'One word'])
      expect(openStates()).toEqual(['true', 'false'])
      toggles()[1].click()
      fixture.detectChanges()
      expect(openStates()).toEqual(['false', 'true'])
    })
  })

  it('creates the whole form in one call, emits saved and resets', () => {
    service.createGroup.mockReturnValue(of({ groupId: 'g1', programId: 'do_program', questionCount: 1, updatedOn: 'T1' }))
    let saved: LiFormSaved | undefined
    component.saved.subscribe((event: LiFormSaved) => saved = event)
    setInputs({ batchId: 'batch_1' })
    fillNewForm()

    button('Add').click()

    expect(service.createGroup).toHaveBeenCalledTimes(1)
    expect(service.createGroup).toHaveBeenCalledWith({
      programId: 'do_program',
      sessionId: 'do_session',
      batchId: 'batch_1',
      title: 'Day quiz',
      description: '',
      questions: [expect.objectContaining({
        type: 'SINGLE', mode: 'GRADED', text: '<p>Pick one</p>', correctOptionIds: ['o1'],
        options: [{ id: 'o1', text: '<p>A</p>' }, { id: 'o2', text: '<p>B</p>' }],
      })],
    })
    expect(saved).toEqual({
      action: 'created', groupId: 'g1', programId: 'do_program', sessionId: 'do_session', batchId: 'batch_1',
      title: 'Day quiz', questionCount: 1, updatedOn: 'T1',
    })
    expect(component.title).toBe('')
    expect(component.questions.length).toBe(1)
    expect(component.questions[0].text).toBe('')
  })

  it('ignores a second Add while the first is saving', () => {
    const pending = new Subject<any>()
    service.createGroup.mockReturnValue(pending)
    fillNewForm()
    component.submit()
    component.submit()
    expect(service.createGroup).toHaveBeenCalledTimes(1)
    expect(component.saving).toBe(true)
    expect(component.canSubmit).toBe(false)
  })

  it('prefills an existing form and updates it with its updatedOn', () => {
    service.updateGroup.mockReturnValue(of({ groupId: 'g7', questionCount: 2, updatedOn: 'T2' }))
    let saved: LiFormSaved | undefined
    component.saved.subscribe((event: LiFormSaved) => saved = event)
    setInputs({ groupId: 'g7', form: savedForm })

    expect(component.isEdit).toBe(true)
    expect(component.title).toBe('Warm up')
    expect(component.questions.map(q => q.type)).toEqual(['SINGLE', 'WORD_CLOUD'])
    expect(button('Update')).toBeDefined()

    component.submit()

    expect(service.updateGroup).toHaveBeenCalledWith('do_program', 'g7', {
      sessionId: 'do_session',
      title: 'Warm up',
      description: 'kept as is',
      updatedOn: '2026-11-20T10:00:00Z',
      questions: [
        expect.objectContaining({ type: 'SINGLE', correctOptionIds: ['o2'] }),
        expect.objectContaining({ type: 'WORD_CLOUD', maxChars: 20 }),
      ],
    })
    expect(saved && saved.action).toBe('updated')
    expect(saved && saved.groupId).toBe('g7')
    expect(component.isEdit).toBe(false)
  })

  it('updates a form attached from another session with the session that owns it', () => {
    service.updateGroup.mockReturnValue(of({ groupId: 'g7', questionCount: 2, updatedOn: 'T2' }))
    setInputs({ groupId: 'g7', groupSessionId: 'do_source', form: savedForm })
    component.submit()
    expect(service.updateGroup).toHaveBeenCalledWith('do_program', 'g7', expect.objectContaining({ sessionId: 'do_source' }))
  })

  it('uses a form without groupId as a template for a new form', () => {
    service.createGroup.mockReturnValue(of({ groupId: 'g9', programId: 'do_program', questionCount: 2, updatedOn: 'T' }))
    setInputs({ form: savedForm })
    expect(component.isEdit).toBe(false)
    component.submit()
    expect(service.createGroup).toHaveBeenCalled()
    expect(service.createGroup.mock.calls[0][0]).not.toHaveProperty('updatedOn')
  })

  it('stays disabled when asked to edit a form it was not given', () => {
    setInputs({ groupId: 'g7', form: null })
    expect(component.loadError).not.toBe('')
    expect(component.formDisabled).toBe(true)
    expect(component.canSubmit).toBe(false)
  })

  it('offers Use as Template when the form is locked, and then adds a copy', () => {
    service.updateGroup.mockReturnValue(failWith(new LiveInteractionApiError('RTS_GROUP_LOCKED', 409)))
    service.createGroup.mockReturnValue(of({ groupId: 'g8', programId: 'do_program', questionCount: 2, updatedOn: 'T' }))
    const errors: LiveInteractionApiError[] = []
    component.error.subscribe((err: LiveInteractionApiError) => errors.push(err))
    setInputs({ groupId: 'g7', form: savedForm })

    component.submit()
    fixture.detectChanges()

    expect(component.locked).toBe(true)
    expect(component.canSubmit).toBe(false)
    expect(fixture.nativeElement.textContent).toContain('already has responses')
    expect(errors.length).toBe(1)
    expect(component.title).toBe('Warm up')

    button('Use as Template').click()
    fixture.detectChanges()

    expect(component.isEdit).toBe(false)
    expect(component.title).toBe('Warm up (Copy)')
    expect(component.questions.length).toBe(2)
    expect(button('Add')).toBeDefined()

    component.submit()
    expect(service.createGroup).toHaveBeenCalledWith(expect.objectContaining({ title: 'Warm up (Copy)', description: 'kept as is' }))
  })

  it('shows a form that read says is locked as locked before any Update', () => {
    setInputs({ groupId: 'g7', form: { ...savedForm, locked: true } })
    fixture.detectChanges()
    expect(component.locked).toBe(true)
    expect(component.canSubmit).toBe(false)
    expect(fixture.nativeElement.textContent).toContain('already has responses')
    expect(service.updateGroup).not.toHaveBeenCalled()
  })

  it('shows other failures and keeps what was typed', () => {
    service.createGroup.mockReturnValue(failWith(new LiveInteractionApiError('SERVER_ERROR', 500)))
    fillNewForm()
    component.submit()
    fixture.detectChanges()
    expect(component.saveError).toContain('Couldn\'t save')
    expect(component.locked).toBe(false)
    expect(component.title).toBe('Day quiz')
    expect(component.canSubmit).toBe(true)
  })

  it('Delete drops the draft and emits cancelled', () => {
    let cancelled = 0
    component.cancelled.subscribe(() => cancelled++)
    fillNewForm()
    component.addQuestion()
    button('Delete').click()
    expect(cancelled).toBe(1)
    expect(component.title).toBe('')
    expect(component.questions.length).toBe(1)
  })

  it('needs 5 characters in the title by default, and says so while typing', () => {
    fillNewForm()
    const input = fixture.nativeElement.querySelector('input[type="text"]') as HTMLInputElement
    const type = (value: string) => {
      input.value = value
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }
    type('Quiz')
    expect(fixture.nativeElement.querySelector('.li-error').textContent.trim()).toBe('Use at least 5 characters')
    expect(button('Add').disabled).toBe(true)
    type('Quiz1')
    expect(fixture.nativeElement.querySelector('.li-error')).toBeNull()
    expect(button('Add').disabled).toBe(false)
  })

  it('shows the error at once for a saved title that is too short', () => {
    setInputs({ groupId: 'g7', form: { ...savedForm, title: 'Quiz' } })
    expect(fixture.nativeElement.querySelector('.li-error').textContent.trim()).toBe('Use at least 5 characters')
    expect(component.canSubmit).toBe(false)
  })

  it('takes the host title lengths and discard label', () => {
    setInputs({ titleMinLength: 10, titleMaxLength: 100, discardLabel: 'Clear' })
    fillNewForm()
    expect(component.canSubmit).toBe(false)
    expect(component.titleError).toBe('Use at least 10 characters')
    component.title = 'x'.repeat(101)
    expect(component.titleError).toBe('Use at most 100 characters')
    component.title = 'Quiz for day one'
    expect(component.canSubmit).toBe(true)
    fixture.detectChanges()
    expect(button('Clear')).toBeTruthy()
    expect(button('Delete')).toBeUndefined()
  })

  it('refuses a title that fails the host pattern, with the host message', () => {
    setInputs({ titlePattern: /^(?![\s\S]*<[^>]*>)[\s\S]*$/, titlePatternError: 'HTML or Js is not allowed' })
    fillNewForm()
    component.title = '<b>x</b>'
    expect(component.titleValid).toBe(false)
    expect(component.titleError).toBe('HTML or Js is not allowed')
    expect(component.canSubmit).toBe(false)
    component.titleTouched = true
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.li-error').textContent.trim()).toBe('HTML or Js is not allowed')
    expect(button('Add').disabled).toBe(true)

    component.title = 'Quiz for day one'
    expect(component.titleValid).toBe(true)
    expect(component.canSubmit).toBe(true)
  })

  it('has a message of its own for a failed pattern, and takes a pattern string', () => {
    setInputs({ titlePattern: '^[a-z ]+$' })
    fillNewForm()
    component.title = 'Quiz 1'
    expect(component.titleError).toBe('The title has characters that are not allowed')
    component.title = 'day quiz'
    expect(component.titleValid).toBe(true)
  })

  it('accepts any title without a pattern, as the creator does', () => {
    fillNewForm()
    component.title = '<b>x</b>'
    expect(component.titleValid).toBe(true)
    expect(component.canSubmit).toBe(true)
  })

  it('is read-only when disabled', () => {
    setInputs({ disabled: true })
    expect(component.formDisabled).toBe(true)
    expect(button('Add')).toBeUndefined()
    expect(button('Add Questions')).toBeUndefined()
    component.addQuestion()
    expect(component.questions.length).toBe(1)
  })

  it('shows the field the server refused, in words', () => {
    const refused = { status: 400, error: { params: { err: 'RTS_INVALID_REQUEST', errmsg: 'questions[0].options[1].text: duplicate option text' } } }
    service.createGroup.mockReturnValue(failWith(new LiveInteractionApiError('RTS_INVALID_REQUEST', 400, refused)))
    fillNewForm()
    component.submit()
    fixture.detectChanges()
    expect(component.saveError).toBe('Couldn\'t save the interaction. Question 1, option 2: duplicate option text.')
    expect(fixture.nativeElement.textContent).toContain('Question 1, option 2: duplicate option text.')
  })

  describe('liSaveErrorMessage', () => {
    const invalid = (errmsg: string) => new LiveInteractionApiError('RTS_INVALID_REQUEST', 400, { error: { params: { errmsg } } })

    it('names the question, and the option when there is one', () => {
      expect(liSaveErrorMessage(invalid('questions[2].maxChars: must be at least 1')))
        .toBe('Couldn\'t save the interaction. Question 3: must be at least 1.')
    })

    it('passes any other reason for an invalid request through', () => {
      expect(liSaveErrorMessage(invalid('title is too long.'))).toBe('Couldn\'t save the interaction: title is too long.')
    })

    it('keeps the general message for other failures', () => {
      expect(liSaveErrorMessage(new LiveInteractionApiError('SERVER_ERROR', 500))).toBe('Couldn\'t save the interaction. Please try again.')
      expect(liSaveErrorMessage(null)).toBe('Couldn\'t save the interaction. Please try again.')
    })
  })

  describe('withCopySuffix', () => {
    it('adds " (Copy)" within the 70 character limit', () => {
      expect(withCopySuffix('Quiz ')).toBe('Quiz (Copy)')
      const long = 'x'.repeat(70)
      const copy = withCopySuffix(long)
      expect(copy.length).toBe(70)
      expect(copy.endsWith(' (Copy)')).toBe(true)
    })

    it('does not stack copies', () => {
      expect(withCopySuffix('Quiz (Copy)')).toBe('Quiz (Copy)')
    })
  })
})
