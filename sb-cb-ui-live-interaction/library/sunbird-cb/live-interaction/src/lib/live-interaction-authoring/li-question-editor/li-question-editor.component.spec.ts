import { newQuestionDraft } from '../li-form-builder/li-form-draft'
import { LiQuestionEditorComponent } from './li-question-editor.component'

describe('LiQuestionEditorComponent', () => {
  let component: LiQuestionEditorComponent
  let changes: number

  beforeEach(() => {
    component = new LiQuestionEditorComponent(null)
    component.question = newQuestionDraft()
    changes = 0
    component.changed.subscribe(() => changes++)
  })

  it('shows Graded / Poll and options only for choice types', () => {
    expect(component.isChoice).toBe(true)
    component.onType('MULTI')
    expect(component.isChoice).toBe(true)
    component.onType('TEXT')
    expect(component.isChoice).toBe(false)
    component.onType('WORD_CLOUD')
    expect(component.isChoice).toBe(false)
  })

  it('hides problems until the question has been worked on', () => {
    expect(component.issueMessages).toEqual([])
    component.onText('<p>Q</p>')
    expect(component.issueMessages).toEqual([])
    component.markChanged()
    expect(component.issueMessages).toEqual(['Every option needs text or an image', 'Mark the correct option'])
  })

  it('flags an empty character limit for open ended', () => {
    component.onType('TEXT')
    component.onText('<p>Why?</p>')
    component.onMaxChars('')
    expect(component.maxCharsInvalid).toBe(true)
    expect(component.issueMessages).toEqual(['Enter a character limit from 1 to 300'])
    component.onMaxChars('301')
    expect(component.issueMessages).toEqual(['Enter a character limit from 1 to 300'])
    component.onMaxChars('300')
    expect(component.issueMessages).toEqual([])
  })

  it('word cloud: the limit is 20 per word; Max Words shows only when the host turns it on', () => {
    component.onType('WORD_CLOUD')
    component.onText('<p>One word?</p>')
    expect(component.maxCharsLimit).toBe(20)
    expect(component.question.maxChars).toBe(20)
    component.onMaxChars('25')
    expect(component.issueMessages).toEqual(['Enter a character limit from 1 to 20'])
    component.onMaxChars('20')
    expect(component.showMaxWords).toBe(false)
    // off: a bad word count is not shown (the field is not there to fix it)
    component.question.maxWords = 0
    expect(component.issueMessages).toEqual([])
  })

  it('Max Words, when the host turns it on: one word only', () => {
    const editor = new LiQuestionEditorComponent(null, { maxWords: true })
    editor.question = newQuestionDraft()
    editor.onType('WORD_CLOUD')
    editor.onText('<p>One word?</p>')
    expect(editor.showMaxWords).toBe(true)
    editor.onMaxWords('2')
    expect(editor.maxWordsInvalid).toBe(true)
    expect(editor.issueMessages).toEqual(['Enter 1 word'])
    editor.onMaxWords('1')
    expect(editor.question.maxWords).toBe(1)
    expect(editor.issueMessages).toEqual([])
  })

  it('shows the plain text of a question saved as rich text, and stores what is typed as plain text', () => {
    component.question.text = '<p>Who is <b>Don</b> Norman?</p>'
    expect(component.questionText).toBe('Who is Don Norman?')
    component.onText('Who is Don Norman?')
    expect(component.question.text).toBe('Who is Don Norman?')
  })

  it('names the current type for the menu, and ignores picking it again', () => {
    expect(component.typeLabel).toBe('Single Choice')
    component.onType('SINGLE')
    expect(changes).toBe(0)
    component.onType('WORD_CLOUD')
    expect(component.typeLabel).toBe('Word Cloud')
  })

  it('switches mode and reports each change', () => {
    component.onMode('POLL')
    expect(component.question.mode).toBe('POLL')
    expect(component.question.touched).toBe(true)
    expect(changes).toBe(1)
  })

  it('sums the question up for its collapsed card', () => {
    expect(component.summary).toBe('No question yet')
    expect(component.incomplete).toBe(true)
    expect(component.issueMessages).toEqual([])
    component.question.text = '<p>Who is <b>Don</b> Norman?</p>'
    expect(component.summary).toBe('Who is Don Norman?')
    component.question.text = '<p><img src="https://host/a.png"></p>'
    expect(component.summary).toBe('Image question')
  })
})
