import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog'
import { MatIconModule } from '@angular/material/icon'
import { LiConfirmDialogComponent, LiConfirmDialogData } from './li-confirm-dialog.component'

describe('LiConfirmDialogComponent', () => {
  let fixture: ComponentFixture<LiConfirmDialogComponent>
  let dialogRef: { close: jest.Mock }

  function render(data: LiConfirmDialogData): HTMLElement {
    dialogRef = { close: jest.fn() }
    TestBed.configureTestingModule({
      declarations: [LiConfirmDialogComponent],
      imports: [MatIconModule],
      providers: [
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    })
    fixture = TestBed.createComponent(LiConfirmDialogComponent)
    fixture.detectChanges()
    return fixture.nativeElement as HTMLElement
  }

  const closeData: LiConfirmDialogData = {
    description: 'Close this session for everyone? Learners can no longer respond.',
    confirmLabel: 'Close Session',
    cancelLabel: 'Cancel',
    iconName: 'stop_circle',
    type: 'warning',
  }

  it('shows the text, the icon in its tone, and Cancel before the confirm button', () => {
    const element = render(closeData)
    expect(element.querySelector('.li-confirm-text')!.textContent!.trim()).toBe(closeData.description)
    const icon = element.querySelector('.li-confirm-icon') as HTMLElement
    expect(icon.textContent!.trim()).toBe('stop_circle')
    expect(icon.classList).toContain('li-confirm-icon--warning')
    const buttons = Array.from(element.querySelectorAll('button')).map(b => b.textContent!.trim())
    expect(buttons).toEqual(['Cancel', 'Close Session'])
  })

  it('uses the primary tone and leaves the icon out when none is given', () => {
    let element = render({ ...closeData, type: 'primary', iconName: 'play_circle' })
    expect(element.querySelector('.li-confirm-icon')!.classList).toContain('li-confirm-icon--primary')
    TestBed.resetTestingModule()
    element = render({ ...closeData, iconName: undefined })
    expect(element.querySelector('.li-confirm-icon')).toBeNull()
  })

  it('colours the icon as primary when no type is given', () => {
    const element = render({ ...closeData, type: undefined })
    const icon = element.querySelector('.li-confirm-icon') as HTMLElement
    expect(icon.classList).toContain('li-confirm-icon--primary')
    expect(icon.classList).not.toContain('li-confirm-icon--warning')
  })

  it('leaves the text out when there is no description, and keeps the buttons', () => {
    const element = render({ ...closeData, description: '' })
    expect(element.querySelector('.li-confirm-text')).toBeNull()
    expect(element.querySelector('.li-confirm')!.hasAttribute('aria-labelledby')).toBe(false)
    expect(element.querySelectorAll('button').length).toBe(2)
  })

  it('closes with true from the confirm button', () => {
    const element = render(closeData)
    ;(element.querySelector('.li-confirm-yes') as HTMLButtonElement).click()
    expect(dialogRef.close).toHaveBeenCalledWith(true)
  })

  it('closes with false from Cancel', () => {
    const element = render(closeData)
    ;(element.querySelector('.li-confirm-cancel') as HTMLButtonElement).click()
    expect(dialogRef.close).toHaveBeenCalledWith(false)
  })

  it('treats the text as text, never HTML', () => {
    const element = render({ ...closeData, description: '<b>bold</b>' })
    expect(element.querySelector('.li-confirm-text b')).toBeNull()
    expect(element.querySelector('.li-confirm-text')!.textContent).toContain('<b>bold</b>')
  })

  it('shows the third choice between cancel and confirm, closing with extra', () => {
    const element = render({
      description: 'The live interaction is going on.',
      confirmLabel: 'Leave',
      cancelLabel: 'Stay',
      extraLabel: 'End for everyone',
      iconName: 'warning',
      type: 'warning',
    })
    const buttons = Array.from(element.querySelectorAll('.li-confirm-actions button')).map(item => item.textContent!.trim())
    expect(buttons).toEqual(['Stay', 'End for everyone', 'Leave'])
    ;(element.querySelector('.li-confirm-extra') as HTMLButtonElement).click()
    expect(dialogRef.close).toHaveBeenCalledWith('extra')
  })

  it('has no third button without an extra label', () => {
    const element = render(closeData)
    expect(element.querySelector('.li-confirm-extra')).toBeNull()
    expect(element.querySelectorAll('.li-confirm-actions button').length).toBe(2)
  })
})
