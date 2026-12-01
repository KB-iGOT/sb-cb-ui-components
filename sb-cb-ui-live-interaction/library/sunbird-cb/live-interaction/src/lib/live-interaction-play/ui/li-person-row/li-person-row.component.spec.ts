import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LiStatusPillComponent } from '../li-status-pill/li-status-pill.component'
import { LiPersonRowComponent, liInitials } from './li-person-row.component'

describe('liInitials', () => {
  it('takes the first letters of the first and last word', () => {
    expect(liInitials('Anita Sharma')).toBe('AS')
    expect(liInitials('Anita Kumari Sharma')).toBe('AS')
    expect(liInitials('rahul')).toBe('R')
    expect(liInitials('  ')).toBe('?')
    expect(liInitials(null)).toBe('?')
  })
})

describe('LiPersonRowComponent', () => {
  let fixture: ComponentFixture<LiPersonRowComponent>
  let element: HTMLElement

  function render(inputs: Record<string, any>): void {
    fixture = TestBed.createComponent(LiPersonRowComponent)
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, inputs[key]))
    fixture.detectChanges()
    element = fixture.nativeElement
  }

  function text(selector: string): string | null {
    const found = element.querySelector(selector)
    return found ? (found.textContent || '').trim() : null
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [LiPersonRowComponent, LiStatusPillComponent] })
  })

  it('shows initials, name, time and a Joined chip', () => {
    render({ name: 'Anita Sharma', time: '1 min ago', chip: 'joined', chipLabel: 'Joined' })
    expect(text('.li-person-avatar')).toBe('AS')
    expect(text('.li-person-name')).toBe('Anita Sharma')
    expect(text('.li-person-time')).toBe('1 min ago')
    expect(text('.li-pill')).toBe('Joined')
    expect(element.querySelector('.li-person-subtitle')).toBeNull()
  })

  it('shows no time when there is none', () => {
    render({ name: 'Anita Sharma', time: null, chip: 'joined' })
    expect(element.querySelector('.li-person-time')).toBeNull()
    expect(text('.li-pill')).toBe('Joined')
  })

  it('greys a person who left, with a Left chip', () => {
    render({ name: 'Anita Sharma', chip: 'left', muted: true })
    expect(element.querySelector('.li-person--muted')).toBeTruthy()
    expect(element.querySelector('.li-pill--left')).toBeTruthy()
  })

  it('shows the subtitle and an ID', () => {
    render({ name: 'Anita Sharma', subtitle: 'Section Officer', idText: 'KY-31077' })
    expect(text('.li-person-subtitle')).toBe('Section Officer')
    expect(text('.li-person-id')).toBe('KY-31077')
  })

  it('shows the avatar image, and initials when it fails to load', () => {
    render({ name: 'Anita Sharma', avatarUrl: 'https://example.test/a.png' })
    const image = element.querySelector('.li-person-avatar img') as HTMLImageElement
    expect(image.getAttribute('src')).toBe('https://example.test/a.png')
    image.dispatchEvent(new Event('error'))
    fixture.detectChanges()
    expect(element.querySelector('.li-person-avatar img')).toBeNull()
    expect(text('.li-person-avatar')).toBe('AS')
  })

  it('renders a learner-supplied name as text, never as HTML', () => {
    render({ name: '<b>bold</b><img src=x onerror=alert(1)>' })
    const name = element.querySelector('.li-person-name') as HTMLElement
    expect(name.querySelector('b')).toBeNull()
    expect(name.querySelector('img')).toBeNull()
    expect(name.textContent).toBe('<b>bold</b><img src=x onerror=alert(1)>')
  })
})
