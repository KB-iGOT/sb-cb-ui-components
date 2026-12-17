import { LiQuestionsListComponent } from './li-questions-list.component'

describe('LiQuestionsListComponent', () => {
  let component: LiQuestionsListComponent
  let imageZoom: { showHover: jest.Mock, hideHover: jest.Mock, open: jest.Mock, close: jest.Mock }
  const on = (target: any) => ({ target, preventDefault: jest.fn() } as any)

  beforeEach(() => {
    imageZoom = { showHover: jest.fn(), hideHover: jest.fn(), open: jest.fn(), close: jest.fn() }
    component = new LiQuestionsListComponent(imageZoom as any)
  })

  it('labels each question with its type, and mode for choice questions', () => {
    expect(component.questionLabel({ type: 'SINGLE', mode: 'POLL', text: 'x' } as any)).toBe('Single Choice · Poll')
    expect(component.questionLabel({ type: 'MULTI', text: 'x' } as any)).toBe('Multiple Choice · Graded')
    expect(component.questionLabel({ type: 'WORD_CLOUD', text: 'x' } as any)).toBe('Word Cloud')
  })

  it('marks the correct options of a graded question, and none of a poll', () => {
    const option = { id: 'o2', text: 'B' }
    expect(component.isCorrect({ type: 'SINGLE', mode: 'GRADED', text: 'x', correctOptionIds: ['o2'] }, option)).toBe(true)
    expect(component.isCorrect({ type: 'MULTI', mode: 'GRADED', text: 'x', correctOptionIds: ['o1'] }, option)).toBe(false)
    expect(component.isCorrect({ type: 'SINGLE', mode: 'POLL', text: 'x', correctOptionIds: ['o2'] }, option)).toBe(false)
  })

  it('shows a bigger view of an image on hover, and drops it when the pointer leaves or the list scrolls', () => {
    const image = document.createElement('img')
    component.onImageOver(on(image))
    expect(imageZoom.showHover).toHaveBeenCalledWith(image)
    component.onImageOut(on(image))
    component.onScroll()
    expect(imageZoom.hideHover).toHaveBeenCalledTimes(2)
  })

  it('opens an image in full on click', () => {
    const image = document.createElement('img')
    const click = on(image)
    component.onImageClick(click)
    expect(imageZoom.open).toHaveBeenCalledWith(image)
    expect(click.preventDefault).toHaveBeenCalled()
  })

  it('ignores everything but images', () => {
    const text = document.createElement('span')
    component.onImageOver(on(text))
    component.onImageOut(on(text))
    component.onImageClick(on(text))
    expect(imageZoom.showHover).not.toHaveBeenCalled()
    expect(imageZoom.hideHover).not.toHaveBeenCalled()
    expect(imageZoom.open).not.toHaveBeenCalled()
  })

  it('drops a hover view when it goes', () => {
    component.ngOnDestroy()
    expect(imageZoom.hideHover).toHaveBeenCalled()
  })
})
