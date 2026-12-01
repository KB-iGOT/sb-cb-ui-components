import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatIconModule } from '@angular/material/icon'
import { LiCountdownComponent } from './li-countdown.component'

describe('LiCountdownComponent', () => {
  let fixture: ComponentFixture<LiCountdownComponent>

  function render(inputs: Partial<LiCountdownComponent>): void {
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, (inputs as any)[key]))
    fixture.detectChanges()
  }

  function pill(): HTMLElement {
    return fixture.nativeElement.querySelector('.li-countdown')
  }

  function text(): string {
    return pill().querySelector('.li-countdown-text')!.textContent!.trim()
  }

  beforeEach(() => {
    jest.useFakeTimers({ now: 1000000 })
    TestBed.configureTestingModule({ imports: [MatIconModule], declarations: [LiCountdownComponent] })
    fixture = TestBed.createComponent(LiCountdownComponent)
  })

  afterEach(() => {
    fixture.destroy()
    jest.useRealTimers()
  })

  it('counts down to endsAt while running', () => {
    render({ endsAt: 1030000 })
    expect(text()).toBe('0:30')
    expect(pill().getAttribute('data-state')).toBe('running')
    jest.advanceTimersByTime(5000)
    fixture.detectChanges()
    expect(text()).toBe('0:25')
  })

  it('pulses as ending soon under 10 s, with the label when given', () => {
    render({ endsAt: 1012000, endingSoonLabel: 'Ending soon' })
    expect(pill().classList).toContain('li-countdown--running')
    jest.advanceTimersByTime(3000)
    fixture.detectChanges()
    expect(text()).toBe('0:09')
    expect(pill().classList).toContain('li-countdown--ending-soon')
    expect(pill().querySelector('.li-countdown-soon')!.textContent!.trim()).toBe('Ending soon')
  })

  it('shows 0:00 and closed when the time runs out, and stops ticking', () => {
    render({ endsAt: 1002000 })
    jest.advanceTimersByTime(2500)
    fixture.detectChanges()
    expect(text()).toBe('0:00')
    expect(pill().getAttribute('data-state')).toBe('closed')
    expect((fixture.componentInstance as any).timer).toBeNull()
  })

  it('stops at the time left when answers close early', () => {
    render({ endsAt: 1030000 })
    jest.advanceTimersByTime(10000)
    render({ closed: true })
    expect(text()).toBe('0:20')
    expect(pill().getAttribute('data-state')).toBe('closed')
    jest.advanceTimersByTime(5000)
    fixture.detectChanges()
    expect(text()).toBe('0:20')
  })

  it('says No time limit without endsAt', () => {
    render({ endsAt: null, noLimitLabel: 'No time limit' })
    expect(text()).toBe('No time limit')
    expect(pill().getAttribute('data-state')).toBe('no-limit')
  })

  it('follows the server clock', () => {
    // the server is 10 s ahead: 30 s after its "now" is 20 s from here
    render({ endsAt: 1030000, clockOffset: 10000 })
    expect(text()).toBe('0:20')
  })
})
