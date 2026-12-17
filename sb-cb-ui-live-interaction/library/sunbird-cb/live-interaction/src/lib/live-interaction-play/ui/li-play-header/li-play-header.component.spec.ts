import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatIconModule } from '@angular/material/icon'
import { LiPlayHeaderComponent } from './li-play-header.component'

describe('LiPlayHeaderComponent', () => {
  let fixture: ComponentFixture<LiPlayHeaderComponent>
  let element: HTMLElement

  function render(inputs: Record<string, any>): void {
    fixture = TestBed.createComponent(LiPlayHeaderComponent)
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, inputs[key]))
    fixture.detectChanges()
    element = fixture.nativeElement
  }

  function meta(): string {
    return (element.querySelector('.li-header-meta')!.textContent || '').replace(/\s+/g, ' ').trim()
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [LiPlayHeaderComponent], imports: [MatIconModule] })
  })

  it('shows the title and "N Questions · Created On <date>"', () => {
    render({ title: 'Design Understanding', questionCount: 14, createdOn: '2024-11-09T10:00:00Z' })
    expect(element.querySelector('.li-header-title')!.textContent!.trim()).toBe('Design Understanding')
    expect(meta()).toBe('14 Questions · Created On Nov 09, 2024')
  })

  it('says "1 Question", and leaves out what it does not have', () => {
    render({ title: 'T', questionCount: 1 })
    expect(meta()).toBe('1 Question')
    render({ title: 'T', createdOn: '2024-11-09T10:00:00Z' })
    expect(meta()).toBe('Created On Nov 09, 2024')
    render({ title: 'T' })
    expect(element.querySelector('.li-header-meta')).toBeNull()
  })

  it('leaves out the created part when createdOn is not a date', () => {
    render({ title: 'T', questionCount: 3, createdOn: 'not a date' })
    expect(meta()).toBe('3 Questions')
    render({ title: 'T', createdOn: 'not a date' })
    expect(element.querySelector('.li-header-meta')).toBeNull()
  })

  it('marks the current view and emits only the other one', () => {
    render({ title: 'T', view: 'coordinator' })
    const [coordinator, stage] = Array.from(element.querySelectorAll('.li-view-option')) as HTMLButtonElement[]
    expect(coordinator.textContent!.trim()).toBe('Coordinator')
    expect(coordinator.getAttribute('aria-pressed')).toBe('true')
    expect(stage.textContent!.trim()).toBe('Stage View')
    const emitted: string[] = []
    fixture.componentInstance.viewChange.subscribe((view: string) => emitted.push(view))
    coordinator.click()
    stage.click()
    expect(emitted).toEqual(['stage'])
  })

  it('leaves out the view switch when showViewSwitch is false', () => {
    render({ title: 'T' })
    expect(element.querySelector('.li-view-switch')).toBeTruthy()
    render({ title: 'T', showViewSwitch: false })
    expect(element.querySelector('.li-view-switch')).toBeNull()
    expect(element.querySelector('.li-header-title')!.textContent!.trim()).toBe('T')
  })

  it('emits back', () => {
    render({ title: 'T' })
    const emitted = jest.fn()
    fixture.componentInstance.back.subscribe(emitted)
    ;(element.querySelector('.li-header-back') as HTMLButtonElement).click()
    expect(emitted).toHaveBeenCalledTimes(1)
  })
})
