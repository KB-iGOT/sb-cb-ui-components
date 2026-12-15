import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatIconModule } from '@angular/material/icon'
import { LiQrPanelComponent } from './li-qr-panel.component'

describe('LiQrPanelComponent', () => {
  let fixture: ComponentFixture<LiQrPanelComponent>
  let element: HTMLElement

  function render(inputs: Record<string, any>): void {
    fixture = TestBed.createComponent(LiQrPanelComponent)
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, inputs[key]))
    fixture.detectChanges()
    element = fixture.nativeElement
  }

  function cta(): HTMLButtonElement | null {
    return element.querySelector('.li-qr-cta')
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [LiQrPanelComponent], imports: [MatIconModule] })
  })

  it('blurs the QR with the call to action over it before launch, and hides the code', () => {
    render({ imageUrl: 'qr.png', code: 'ABC123', blurred: true, ctaLabel: 'Launch Live Interaction' })
    expect(element.querySelector('.li-qr-card--blurred')).toBeTruthy()
    expect(cta()!.textContent!.trim()).toBe('Launch Live Interaction')
    expect(element.querySelector('.li-qr-code')).toBeNull()
    const emitted = jest.fn()
    fixture.componentInstance.cta.subscribe(emitted)
    cta()!.click()
    expect(emitted).toHaveBeenCalledTimes(1)
  })

  it('spins and disables the button while busy', () => {
    render({ blurred: true, ctaLabel: 'Launch Live Interaction', ctaBusy: true, ctaBusyLabel: 'Launching…' })
    expect(cta()!.disabled).toBe(true)
    expect(cta()!.querySelector('.li-qr-spinner')).toBeTruthy()
    expect(cta()!.textContent!.trim()).toBe('Launching…')
    expect(cta()!.getAttribute('aria-busy')).toBe('true')
  })

  it('disables the button when it cannot be used', () => {
    render({ blurred: true, ctaLabel: 'Launch', ctaDisabled: true })
    expect(cta()!.disabled).toBe(true)
    const emitted = jest.fn()
    fixture.componentInstance.cta.subscribe(emitted)
    fixture.componentInstance.onCta()
    expect(emitted).not.toHaveBeenCalled()
  })

  it('shows a sharp QR with the join code in large text once live', () => {
    render({ imageUrl: 'qr.png', qrAlt: 'Join QR', code: 'ABC123', codeLabel: 'Join code', blurred: false, ctaLabel: 'Launch' })
    expect(element.querySelector('.li-qr-card--blurred')).toBeNull()
    expect(cta()).toBeNull()
    expect(element.querySelector('.li-qr-code-value')!.textContent!.trim()).toBe('ABC123')
    expect(element.querySelector('.li-qr-image')!.getAttribute('alt')).toBe('Join QR')
  })

  it('shows a placeholder until the image arrives', () => {
    render({ imageUrl: null, blurred: true })
    expect(element.querySelector('.li-qr-image')).toBeNull()
    expect(element.querySelector('.li-qr-placeholder')).toBeTruthy()
  })

  it('shows a message with its action instead of the button when ended', () => {
    render({ blurred: true, ctaLabel: 'Launch', message: 'Session ended', messageActionLabel: 'View report' })
    expect(cta()).toBeNull()
    expect(element.querySelector('.li-qr-message')!.textContent!.trim()).toBe('Session ended')
    const emitted = jest.fn()
    fixture.componentInstance.messageAction.subscribe(emitted)
    ;(element.querySelector('.li-qr-overlay--message button') as HTMLButtonElement).click()
    expect(emitted).toHaveBeenCalledTimes(1)
  })

  it('emits stage from Display QR in Stage View', () => {
    render({ blurred: true, stageLabel: 'Display QR in Stage View' })
    const emitted = jest.fn()
    fixture.componentInstance.stage.subscribe(emitted)
    const button = element.querySelector('.li-qr-stage-btn') as HTMLButtonElement
    expect(button.textContent).toContain('Display QR in Stage View')
    button.click()
    expect(emitted).toHaveBeenCalledTimes(1)
  })

  it('shows the stage note instead of the stage button', () => {
    render({ blurred: true, stageLabel: 'Display QR in Stage View', stageNote: 'Session already completed' })
    expect(element.querySelector('.li-qr-stage-btn')).toBeNull()
    expect(element.querySelector('.li-qr-stage-note')!.textContent!.trim()).toContain('Session already completed')
  })

  it('has no stage button without a label', () => {
    render({ blurred: true })
    expect(element.querySelector('.li-qr-stage-btn')).toBeNull()
  })
})
