import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LiveInteractionPlayModule } from '../../live-interaction-play.module'
import { LiReportDownloadType } from '../../services/li-report-api'
import { LiReportDownloadComponent } from './li-report-download.component'

describe('LiReportDownloadComponent', () => {
  let fixture: ComponentFixture<LiReportDownloadComponent>
  let element: HTMLElement
  let picked: LiReportDownloadType[]

  function render(inputs: Partial<LiReportDownloadComponent>): void {
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, (inputs as any)[key]))
    fixture.detectChanges()
  }

  function text(selector: string): string {
    const found = element.querySelector(selector)
    return found ? (found.textContent || '').replace(/\s+/g, ' ').trim() : ''
  }

  function button(): HTMLButtonElement {
    return element.querySelector('.li-reports-download-btn') as HTMLButtonElement
  }

  function items(): HTMLButtonElement[] {
    return Array.from(element.querySelectorAll('.li-reports-download-item')) as HTMLButtonElement[]
  }

  function menu(): HTMLElement | null {
    return element.querySelector('.li-reports-download-menu')
  }

  function open(): void {
    button().click()
    fixture.detectChanges()
  }

  beforeEach(() => {
    jest.useFakeTimers()
    TestBed.configureTestingModule({ imports: [LiveInteractionPlayModule] })
    fixture = TestBed.createComponent(LiReportDownloadComponent)
    element = fixture.nativeElement
    picked = []
    fixture.componentInstance.download.subscribe((type: LiReportDownloadType) => picked.push(type))
    fixture.detectChanges()
  })

  afterEach(() => {
    fixture.destroy()
    jest.useRealTimers()
  })

  it('is a closed menu button', () => {
    expect(text('.li-reports-download-btn')).toBe('Download report')
    expect(button().getAttribute('aria-haspopup')).toBe('menu')
    expect(button().getAttribute('aria-expanded')).toBe('false')
    expect(button().disabled).toBe(false)
    expect(menu()).toBeNull()
  })

  it('opens on its two reports, the first one focused, and closes again', () => {
    open()
    expect(button().getAttribute('aria-expanded')).toBe('true')
    expect(items().map(item => item.textContent!.trim())).toEqual(['Respondents', 'Question results'])
    expect(items().map(item => item.getAttribute('data-type'))).toEqual(['RESPONDENTS', 'QUESTION_RESULTS'])
    expect(items().every(item => item.getAttribute('role') === 'menuitem')).toBe(true)
    jest.runAllTimers()
    expect(document.activeElement).toBe(items()[0])
    open()
    expect(menu()).toBeNull()
  })

  it('each option emits its report and closes the menu', () => {
    open()
    items()[0].click()
    fixture.detectChanges()
    expect(picked).toEqual(['RESPONDENTS'])
    expect(menu()).toBeNull()
    open()
    items()[1].click()
    fixture.detectChanges()
    expect(picked).toEqual(['RESPONDENTS', 'QUESTION_RESULTS'])
  })

  it('moves between the options with the arrows; Escape closes it and gives the focus back', () => {
    document.body.appendChild(element)
    open()
    jest.runAllTimers()
    const list = menu() as HTMLElement
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    expect(document.activeElement).toBe(items()[1])
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    expect(document.activeElement).toBe(items()[0])
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    expect(document.activeElement).toBe(items()[1])
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    fixture.detectChanges()
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(button())
    expect(picked).toEqual([])
    element.remove()
  })

  it('a click outside closes it without picking', () => {
    open()
    document.body.click()
    fixture.detectChanges()
    expect(menu()).toBeNull()
    expect(picked).toEqual([])
  })

  it('waits while a report downloads', () => {
    open()
    render({ downloading: 'RESPONDENTS' })
    expect(menu()).toBeNull()
    expect(button().disabled).toBe(true)
    expect(button().getAttribute('aria-busy')).toBe('true')
    expect(text('.li-reports-download-btn')).toBe('Preparing…')
    expect(element.querySelector('.li-reports-download-spinner')).toBeTruthy()
    render({ downloading: null })
    expect(button().disabled).toBe(false)
    expect(text('.li-reports-download-btn')).toBe('Download report')
  })

  it('disabled: closes, and does not open', () => {
    open()
    render({ disabled: true })
    expect(menu()).toBeNull()
    expect(button().disabled).toBe(true)
    fixture.componentInstance.toggleMenu()
    fixture.detectChanges()
    expect(menu()).toBeNull()
    expect(picked).toEqual([])
  })
})
