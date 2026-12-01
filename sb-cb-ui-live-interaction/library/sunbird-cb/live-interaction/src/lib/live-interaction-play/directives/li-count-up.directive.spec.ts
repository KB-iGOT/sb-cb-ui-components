import { Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LiCountUpDirective, liMotionAllowed } from './li-count-up.directive'

@Component({
  template: '<span [liCountUp]="value" [liCountUpMs]="400"></span>',
  standalone: false,
})
class HostComponent {
  value = 0
}

describe('LiCountUpDirective', () => {
  const originalMatchMedia = window.matchMedia
  let fixture: ComponentFixture<HostComponent>

  function shown(): string {
    return (fixture.nativeElement.querySelector('span') as HTMLElement).textContent || ''
  }

  function set(value: number): void {
    fixture.componentInstance.value = value
    fixture.detectChanges()
  }

  function mockMotion(reduce: boolean): void {
    (window as any).matchMedia = jest.fn(() => ({ matches: reduce }))
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [HostComponent, LiCountUpDirective] })
    fixture = TestBed.createComponent(HostComponent)
  })

  afterEach(() => {
    fixture.destroy()
    ;(window as any).matchMedia = originalMatchMedia
    jest.useRealTimers()
  })

  it('shows the first value at once', () => {
    mockMotion(false)
    set(14)
    expect(shown()).toBe('14')
  })

  it('counts up to a new value over 400 ms', () => {
    jest.useFakeTimers()
    mockMotion(false)
    set(0)
    set(40)
    expect(shown()).toBe('0')
    jest.advanceTimersByTime(100)
    const midway = Number(shown())
    expect(midway).toBeGreaterThan(0)
    expect(midway).toBeLessThan(40)
    jest.advanceTimersByTime(400)
    expect(shown()).toBe('40')
  })

  it('jumps straight to the value under prefers-reduced-motion', () => {
    mockMotion(true)
    set(0)
    set(41)
    expect(shown()).toBe('41')
    expect(liMotionAllowed()).toBe(false)
  })

  it('jumps straight to the value without matchMedia', () => {
    delete (window as any).matchMedia
    set(3)
    set(9)
    expect(shown()).toBe('9')
  })
})
