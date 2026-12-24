import { newQuestionDraft } from '../li-form-builder/li-form-draft'
import { LiOptionListComponent } from './li-option-list.component'

describe('LiOptionListComponent', () => {
  let component: LiOptionListComponent
  let changes: number

  let imageUpload: { check: jest.Mock, upload: jest.Mock }

  beforeEach(() => {
    imageUpload = { check: jest.fn(() => ''), upload: jest.fn(() => Promise.resolve('https://cdn/img.png')) }
    component = new LiOptionListComponent(imageUpload as any)
    component.question = newQuestionDraft()
    changes = 0
    component.changed.subscribe(() => changes++)
  })

  it('adds options up to 20, each with a new id', () => {
    // a new question starts with 2: 17 more make 19, and "Add option" is still on
    for (let i = 0; i < 17; i++) {
      component.addOption()
    }
    expect(component.question.options.length).toBe(19)
    expect(component.canAdd).toBe(true)
    component.addOption()
    expect(component.question.options.length).toBe(20)
    expect(component.canAdd).toBe(false)
    component.addOption()
    expect(component.question.options.length).toBe(20)
    expect(new Set(component.question.options.map(o => o.id)).size).toBe(20)
    expect(changes).toBe(18)
  })

  it('marks an option that repeats an earlier one, once errors are shown', () => {
    const [first, second] = component.question.options
    first.text = '<p>Option A</p>'
    second.text = '<p>Option A</p>'
    expect(component.isDuplicate(first)).toBe(false)
    expect(component.isDuplicate(second)).toBe(true)
    expect(component.isInvalid(second)).toBe(false)
    component.showErrors = true
    expect(component.isInvalid(second)).toBe(true)
    second.text = '<p>Option B</p>'
    expect(component.isInvalid(second)).toBe(false)
  })

  it('does not remove below 2 options', () => {
    expect(component.canRemove).toBe(false)
    component.removeOption(0)
    expect(component.question.options.length).toBe(2)
    expect(changes).toBe(0)
  })

  it('drops a removed option from the correct answers', () => {
    component.addOption()
    component.question.type = 'MULTI'
    component.question.correctOptionIds = ['o1', 'o3']
    component.removeOption(2)
    expect(component.question.options.map(o => o.id)).toEqual(['o1', 'o2'])
    expect(component.question.correctOptionIds).toEqual(['o1'])
  })

  it('keeps one correct option for single choice', () => {
    const [first, second] = component.question.options
    component.toggleCorrect(first, true)
    component.toggleCorrect(second, true)
    expect(component.question.correctOptionIds).toEqual(['o2'])
    component.toggleCorrect(second, false)
    expect(component.question.correctOptionIds).toEqual([])
  })

  it('allows several correct options for multiple choice', () => {
    component.question.type = 'MULTI'
    const [first, second] = component.question.options
    component.toggleCorrect(first, true)
    component.toggleCorrect(second, true)
    expect(component.question.correctOptionIds).toEqual(['o1', 'o2'])
    component.toggleCorrect(first, false)
    expect(component.question.correctOptionIds).toEqual(['o2'])
  })

  it('shows the correct-answer checkbox only when graded', () => {
    expect(component.graded).toBe(true)
    component.question.mode = 'POLL'
    expect(component.graded).toBe(false)
  })

  it('changes nothing when disabled', () => {
    component.disabled = true
    component.addOption()
    expect(component.question.options.length).toBe(2)
  })

  const picked = (file: File | null) => ({ files: file ? [file] : [], value: 'x' } as unknown as HTMLInputElement)

  it('adds an uploaded image to the option, keeping its text', async () => {
    const option = component.question.options[0]
    component.onText(option, 'Red ')
    await component.onImagePicked(option, picked(new File(['x'], 'a.png', { type: 'image/png' })))

    expect(option.text).toBe('Red <img src="https://cdn/img.png" alt="">')
    expect(component.textOf(option)).toBe('Red ')
    expect(component.imageOf(option)).toBe('https://cdn/img.png')
    expect(component.isEmpty(option)).toBe(false)

    component.onText(option, 'Red apple')
    expect(option.text).toBe('Red apple<img src="https://cdn/img.png" alt="">')
    component.removeImage(option)
    expect(option.text).toBe('Red apple')
  })

  it('counts an option with only an image as filled', async () => {
    const option = component.question.options[0]
    await component.onImagePicked(option, picked(new File(['x'], 'a.png', { type: 'image/png' })))
    expect(component.isEmpty(option)).toBe(false)
  })

  it('refuses other files and reports failed uploads', async () => {
    const option = component.question.options[0]
    imageUpload.check.mockReturnValueOnce('Only PNG and JPG images are supported')
    await component.onImagePicked(option, picked(new File(['x'], 'a.gif', { type: 'image/gif' })))
    expect(component.uploadErrors.get('o1')).toBe('Only PNG and JPG images are supported')
    expect(imageUpload.upload).not.toHaveBeenCalled()

    imageUpload.upload.mockReturnValueOnce(Promise.reject(new Error('x')))
    await component.onImagePicked(option, picked(new File(['x'], 'a.png', { type: 'image/png' })))
    expect(component.uploadErrors.get('o1')).toContain('Couldn\'t upload')
    expect(component.uploading.size).toBe(0)
    expect(option.text).toBe('')
  })
})
