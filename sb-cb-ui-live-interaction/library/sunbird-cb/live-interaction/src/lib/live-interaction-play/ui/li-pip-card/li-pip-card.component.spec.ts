import { Component, ViewChild } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatIconModule } from '@angular/material/icon'
import { LiPipView } from '../../models/li-learner.model'
import { LiPipCardComponent, LiPipPosition } from './li-pip-card.component'

@Component({
  template: `<sb-uic-li-pip-card [view]="view" [title]="title" [questionNumber]="questionNumber" [endsAt]="endsAt"
    [timerSec]="timerSec" [position]="position" (expand)="events.push('expand')" (closed)="events.push('close')"
    (rejoin)="events.push('rejoin')" (moved)="moves.push($event)"></sb-uic-li-pip-card>`,
  standalone: false,
})
class HostComponent {
  @ViewChild(LiPipCardComponent, { static: true }) card!: LiPipCardComponent
  view: LiPipView = 'generic'
  title = 'Quick poll'
  questionNumber: number | null = 2
  endsAt: number | null = null
  timerSec: number | null = null
  position: LiPipPosition | null = null
  events: string[] = []
  moves: LiPipPosition[] = []
}

describe('LiPipCardComponent', () => {
  let fixture: ComponentFixture<HostComponent>
  let host: HostComponent
  let element: HTMLElement

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [MatIconModule], declarations: [HostComponent, LiPipCardComponent] })
    fixture = TestBed.createComponent(HostComponent)
    host = fixture.componentInstance
    element = fixture.nativeElement
    fixture.detectChanges()
  })

  afterEach(() => jest.useRealTimers())

  const set = (change: Partial<HostComponent>) => {
    Object.assign(host, change)
    fixture.detectChanges()
  }
  const text = (selector: string) => {
    const found = element.querySelector(selector)
    return found ? (found.textContent || '').replace(/\s+/g, ' ').trim() : ''
  }
  const button = (label: string) => element.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement

  describe('states (§3.4)', () => {
    const cases: [LiPipView, string, string, string][] = [
      ['generic', 'LIVE', 'Expand to view and respond', ''],
      ['not-started', 'NOT STARTED', 'Session starting soon', 'Waiting for the coordinator to begin…'],
      ['question', 'LIVE', 'Question 2 is open', 'Expand to answer'],
      ['answered', 'LIVE', 'Response recorded', 'Waiting for the coordinator…'],
      ['times-up', 'LIVE', 'Time\'s up for Question 2', 'Watch the main screen for what comes next'],
      ['reconnecting', 'RECONNECTING', 'Trying to reconnect…', ''],
      ['lost', 'OFFLINE', 'Connection lost', ''],
      ['ended', 'ENDED', 'Session ended', ''],
    ]
    cases.forEach(([view, pill, title, line]) => {
      it(`${view}: ${pill} · ${title}`, () => {
        set({ view })
        expect(text('.li-pip-pill')).toBe(pill)
        expect(text('.li-pip-body-title')).toBe(title)
        expect(text('.li-pip-body-line')).toBe(line)
        expect(!!element.querySelector('.li-pip-rejoin')).toBe(view === 'lost')
      })
    })
  })

  it('shows the form title in the header, "Live session" without one', () => {
    expect(text('.li-pip-title')).toBe('Quick poll')
    set({ title: '  ' })
    expect(text('.li-pip-title')).toBe('Live session')
  })

  it('without the question number: "A question is open"', () => {
    set({ view: 'question', questionNumber: null })
    expect(text('.li-pip-body-title')).toBe('A question is open')
  })

  it('a timed question counts down in the line and the orange bar', () => {
    jest.useFakeTimers()
    jest.setSystemTime(new Date('2026-12-03T10:00:00Z'))
    set({ view: 'question', endsAt: Date.now() + 25000, timerSec: 50 })
    expect(text('.li-pip-body-line')).toBe('Expand to answer · 0:25 left')
    const fill = element.querySelector('.li-pip-bar-fill') as HTMLElement
    expect(fill.style.transform).toBe('scaleX(0.5)')
    jest.advanceTimersByTime(10000)
    fixture.detectChanges()
    expect(text('.li-pip-body-line')).toBe('Expand to answer · 0:15 left')
  })

  it('no bar without a time limit', () => {
    set({ view: 'question', endsAt: null, timerSec: null })
    expect(element.querySelector('.li-pip-bar')).toBeNull()
    expect(text('.li-pip-body-line')).toBe('Expand to answer')
  })

  it('Expand, Close and Rejoin tell the container', () => {
    button('Expand').click()
    button('Leave live session').click()
    set({ view: 'lost' })
    ;(element.querySelector('.li-pip-rejoin') as HTMLButtonElement).click()
    expect(host.events).toEqual(['expand', 'close', 'rejoin'])
  })

  it('is a polite status region', () => {
    const region = element.querySelector('.li-pip') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    expect(region.getAttribute('aria-live')).toBe('polite')
  })

  describe('moving it', () => {
    const rect = (left: number, top: number) => ({ left, top, width: 340, height: 120, right: left + 340, bottom: top + 120 })

    beforeEach(() => {
      jest.spyOn(host.card.pip.nativeElement, 'getBoundingClientRect').mockReturnValue(rect(600, 500) as any)
    })

    it('drag by the handle: follows the pointer and reports where it ended', () => {
      const card = host.card
      card.onPointerDown({ pointerId: 1, button: 0, clientX: 610, clientY: 510, target: null, preventDefault: () => undefined } as any)
      card.onPointerMove({ pointerId: 1, clientX: 310, clientY: 210 } as any)
      fixture.detectChanges()
      const section = element.querySelector('.li-pip') as HTMLElement
      expect(section.classList).toContain('li-pip--placed')
      expect(section.style.left).toBe('300px')
      expect(section.style.top).toBe('200px')
      card.onPointerUp({ pointerId: 1 } as any)
      expect(host.moves).toEqual([{ x: 300, y: 200 }])
    })

    it('stays inside the window', () => {
      const card = host.card
      card.onPointerDown({ pointerId: 1, button: 0, clientX: 600, clientY: 500, target: null, preventDefault: () => undefined } as any)
      card.onPointerMove({ pointerId: 1, clientX: -500, clientY: 99999 } as any)
      card.onPointerUp({ pointerId: 1 } as any)
      expect(host.moves[0].x).toBe(8)
      expect(host.moves[0].y).toBe(window.innerHeight - 120 - 8)
    })

    it('the arrow keys on the handle move it (Shift: further)', () => {
      const handle = element.querySelector('.li-pip-handle') as HTMLElement
      handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))
      handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true }))
      expect(host.moves).toEqual([{ x: 584, y: 500 }, { x: 584, y: 436 }])
    })

    it('starts where the container says', () => {
      set({ position: { x: 40, y: 50 } })
      const section = element.querySelector('.li-pip') as HTMLElement
      expect(section.style.left).toBe('40px')
      expect(section.style.top).toBe('50px')
    })
  })
})
