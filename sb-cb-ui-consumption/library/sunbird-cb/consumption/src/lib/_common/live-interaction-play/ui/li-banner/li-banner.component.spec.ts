import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatIconModule } from '@angular/material/icon'
import { LiBannerComponent, LiBannerTone } from './li-banner.component'

describe('LiBannerComponent', () => {
  let fixture: ComponentFixture<LiBannerComponent>

  function render(tone: LiBannerTone, actionLabel: string | null = null): HTMLElement {
    fixture = TestBed.createComponent(LiBannerComponent)
    fixture.componentRef.setInput('tone', tone)
    fixture.componentRef.setInput('text', 'Reconnecting…')
    fixture.componentRef.setInput('actionLabel', actionLabel)
    fixture.detectChanges()
    return fixture.nativeElement.querySelector('.li-banner') as HTMLElement
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [LiBannerComponent], imports: [MatIconModule] })
  })

  it.each([
    ['info', 'status'], ['ended', 'status'], ['warn', 'alert'], ['error', 'alert'],
  ] as [LiBannerTone, string][])('renders the %s tone with role %s', (tone, role) => {
    const banner = render(tone)
    expect(banner.classList).toContain(`li-banner--${tone}`)
    expect(banner.getAttribute('role')).toBe(role)
    expect(banner.querySelector('.li-banner-text')!.textContent!.trim()).toBe('Reconnecting…')
    expect(banner.querySelector('button')).toBeNull()
  })

  it('emits action from its button', () => {
    const banner = render('error', 'Retry')
    const emitted = jest.fn()
    fixture.componentInstance.action.subscribe(emitted)
    const button = banner.querySelector('button') as HTMLButtonElement
    expect(button.textContent!.trim()).toBe('Retry')
    button.click()
    expect(emitted).toHaveBeenCalledTimes(1)
  })
})
