import { Component, EventEmitter, Input, Output } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { LiveInteractionAuthoringModule } from '../live-interaction-authoring.module'
import { newQuestionDraft } from '../li-form-builder/li-form-draft'
import { LiQuestionEditorComponent } from '../li-question-editor/li-question-editor.component'
import { LiImageUploadService } from '../services/li-image-upload.service'
import { LI_RICH_TEXT_EDITOR, LiRichTextEditor } from './li-rich-text.component'

/** stands in for the portal's editor */
@Component({
  selector: 'test-rich-editor',
  template: '<div class="fake-editor">{{ value }}</div>',
  standalone: true,
})
class FakeEditorComponent implements LiRichTextEditor {
  static instances: FakeEditorComponent[] = []
  @Input() value = ''
  @Input() placeholder = ''
  @Input() size: 'question' | 'option' = 'question'
  @Output() valueChange = new EventEmitter<string>()
  constructor() { FakeEditorComponent.instances.push(this) }
}

describe('LiRichTextComponent with a host editor', () => {
  let fixture: ComponentFixture<LiQuestionEditorComponent>

  function create(disabled = false) {
    FakeEditorComponent.instances = []
    TestBed.configureTestingModule({
      imports: [LiveInteractionAuthoringModule, NoopAnimationsModule],
      providers: [
        { provide: LI_RICH_TEXT_EDITOR, useValue: FakeEditorComponent },
        { provide: LiImageUploadService, useValue: { check: () => '', upload: jest.fn() } },
      ],
    })
    fixture = TestBed.createComponent(LiQuestionEditorComponent)
    fixture.componentInstance.question = newQuestionDraft()
    fixture.componentInstance.question.text = '<p>Who?</p>'
    fixture.componentInstance.disabled = disabled
    fixture.detectChanges()
  }

  it('edits the question and every option with the host editor, and drops the plain inputs and ⬆', () => {
    create()
    const element: HTMLElement = fixture.nativeElement
    expect(FakeEditorComponent.instances.map(editor => editor.size)).toEqual(['question', 'option', 'option'])
    expect(FakeEditorComponent.instances[0].value).toBe('<p>Who?</p>')
    expect(FakeEditorComponent.instances[1].placeholder).toBe('Add Option')
    expect(element.querySelectorAll('input.li-input').length).toBe(0)
    expect(element.querySelector('[aria-label^="Upload image"]')).toBeNull()
  })

  it('stores what the editors send', () => {
    create()
    const question = fixture.componentInstance.question
    FakeEditorComponent.instances[0].valueChange.emit('<p>Who is <b>Don</b>?</p>')
    FakeEditorComponent.instances[2].valueChange.emit('<p><img src="a.png"></p>')
    expect(question.text).toBe('<p>Who is <b>Don</b>?</p>')
    expect(question.options[1].text).toBe('<p><img src="a.png"></p>')
    expect(question.touched).toBe(true)
  })

  it('does not count the editors reporting their empty content on load as an edit', () => {
    create()
    const question = fixture.componentInstance.question
    question.text = ''
    FakeEditorComponent.instances[0].valueChange.emit('<p>Who?</p>')
    question.touched = false
    FakeEditorComponent.instances[1].valueChange.emit('')
    FakeEditorComponent.instances[2].valueChange.emit('<p>&nbsp;</p>')
    fixture.detectChanges()

    expect(question.touched).toBe(false)
    expect(fixture.nativeElement.querySelectorAll('.li-rich.invalid').length).toBe(0)
    expect(fixture.nativeElement.querySelector('.li-issues')).toBeNull()
  })

  it('marks the correct answer with radios for Single Choice and checkboxes for Multiple Choice', () => {
    create()
    const element: HTMLElement = fixture.nativeElement
    const radios = () => Array.from(element.querySelectorAll('.li-option-correct input[type="radio"]')) as HTMLInputElement[]
    expect(radios().length).toBe(2)
    expect(new Set(radios().map(radio => radio.name)).size).toBe(1)

    radios()[1].click()
    fixture.detectChanges()
    expect(fixture.componentInstance.question.correctOptionIds).toEqual(['o2'])
    radios()[0].click()
    fixture.detectChanges()
    expect(fixture.componentInstance.question.correctOptionIds).toEqual(['o1'])

    fixture.componentInstance.onType('MULTI')
    fixture.detectChanges()
    expect(radios().length).toBe(0)
    expect(element.querySelectorAll('.li-option-correct input[type="checkbox"]').length).toBe(2)
  })

  it('does not push a value back into the editor that sent it', () => {
    create()
    const editor = FakeEditorComponent.instances[0]
    editor.valueChange.emit('<p>typed</p>')
    editor.value = 'editor state'
    fixture.detectChanges()
    expect(editor.value).toBe('editor state')
  })

  it('shows the saved text read-only when disabled, without editors', () => {
    create(true)
    expect(FakeEditorComponent.instances.length).toBe(0)
    expect(fixture.nativeElement.querySelector('.li-rich-readonly').innerHTML).toContain('Who?')
  })
})
