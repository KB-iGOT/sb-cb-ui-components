import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatIconModule } from '@angular/material/icon'
import { LiTimerControlComponent } from './li-timer-control.component'

describe('LiTimerControlComponent', () => {
  let fixture: ComponentFixture<LiTimerControlComponent>
  let element: HTMLElement
  let enabled: boolean[]
  let seconds: number[]

  function render(inputs: Partial<LiTimerControlComponent>): void {
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, (inputs as any)[key]))
    fixture.detectChanges()
  }

  function button(selector: string): HTMLButtonElement {
    return element.querySelector(selector) as HTMLButtonElement
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [MatIconModule], declarations: [LiTimerControlComponent] })
    fixture = TestBed.createComponent(LiTimerControlComponent)
    element = fixture.nativeElement
    enabled = []
    seconds = []
    fixture.componentInstance.enabledChange.subscribe((value: boolean) => enabled.push(value))
    fixture.componentInstance.secondsChange.subscribe((value: number) => seconds.push(value))
  })

  it('shows "− ⏱ 30 sec +" when on, and steps by the step', () => {
    render({ enabled: true, seconds: 30, step: 10, min: 10, max: 600 })
    expect(element.querySelector('.li-stepper-value')!.textContent!.replace(/\s+/g, ' ')).toContain('30 sec')
    expect(button('.li-switch').getAttribute('aria-checked')).toBe('true')
    button('.li-stepper-plus').click()
    button('.li-stepper-minus').click()
    expect(seconds).toEqual([40, 20])
  })

  it('keeps within min and max', () => {
    render({ seconds: 10, min: 10, max: 15, step: 10 })
    expect(button('.li-stepper-minus').disabled).toBe(true)
    button('.li-stepper-plus').click()
    expect(seconds).toEqual([15])
    render({ seconds: 15 })
    expect(button('.li-stepper-plus').disabled).toBe(true)
  })

  it('hides the stepper when off, and the toggle emits the other state', () => {
    render({ enabled: false })
    expect(element.querySelector('.li-stepper')).toBeNull()
    expect(button('.li-switch').getAttribute('aria-checked')).toBe('false')
    button('.li-switch').click()
    expect(enabled).toEqual([true])
  })

  it('has its own info text, not the delayed title of the browser', () => {
    const labels = { ...fixture.componentInstance.labels, timerInfo: 'Off: no time limit.' }
    render({ labels })
    const info = element.querySelector('.li-timer-info')!
    expect(info.querySelector('.li-timer-tip')!.textContent).toBe('Off: no time limit.')
    expect(info.getAttribute('aria-label')).toBe('Off: no time limit.')
    expect(info.getAttribute('tabindex')).toBe('0')
    expect(element.querySelector('[title]')).toBeNull()
    render({ labels: { ...labels, timerInfo: '' } })
    expect(element.querySelector('.li-timer-info')).toBeNull()
  })

  it('does nothing while disabled', () => {
    render({ enabled: true, disabled: true })
    expect(button('.li-switch').disabled).toBe(true)
    expect(button('.li-stepper-plus').disabled).toBe(true)
    fixture.componentInstance.toggle()
    fixture.componentInstance.change(1)
    expect(enabled).toEqual([])
    expect(seconds).toEqual([])
  })
})
