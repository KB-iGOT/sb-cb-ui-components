import { waitForAsync, ComponentFixture, TestBed } from '@angular/core/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { MatDialog } from '@angular/material/dialog'
import { TranslateModule } from '@ngx-translate/core'
import { of } from 'rxjs'
import { AttendanceCardComponent } from './attendance-card.component'
import { AttendanceHelperComponent } from '../attendance-helper/attendance-helper.component'

describe('AttendanceCardComponent', () => {
  let component: AttendanceCardComponent
  let fixture: ComponentFixture<AttendanceCardComponent>
  let dialog: any

  beforeEach(waitForAsync(() => {
    dialog = { open: jest.fn().mockReturnValue({ afterClosed: () => of(null) }) }
    TestBed.configureTestingModule({
      declarations: [AttendanceCardComponent],
      imports: [TranslateModule.forRoot()],
      providers: [{ provide: MatDialog, useValue: dialog }],
      schemas: [NO_ERRORS_SCHEMA],
    })
    .compileComponents()
  }))

  beforeEach(() => {
    fixture = TestBed.createComponent(AttendanceCardComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('should open the attendance helper dialog with helper config', () => {
    component.config = { attendenceHelp: { title: 'help' } }
    component.openHelp('content')
    expect(dialog.open).toHaveBeenCalledWith(AttendanceHelperComponent, {
      maxWidth: '1250px',
      data: { content: 'content', helperConfig: { title: 'help' } },
    })
  })

  const el = () => fixture.nativeElement as HTMLElement

  it('shows the unmarked status and a QR tile, with no hint line, while attendance is not marked', () => {
    component.session = { completionStatus: 1 } as any
    fixture.detectChanges()
    expect(component.marked).toBe(false)
    expect(el().querySelector('.att-card--marked')).toBeNull()
    expect(el().querySelector('.att-status')!.textContent).toContain('attendancecard.unmarked')
    expect(el().querySelector('.att-status--marked')).toBeNull()
    expect(el().querySelector('.att-hint')).toBeNull() // the hint is in the help pop-up, so both cards are one height
    expect(el().querySelector('.att-icon img')!.getAttribute('src')).toBe('/assets/icons/attendance_qr.svg')
  })

  it('shows the marked status with a tick and no hint once attendance is marked', () => {
    component.session = { completionStatus: 2, lastCompletedTime: '2026-12-16T10:05:00' } as any
    fixture.detectChanges()
    expect(component.marked).toBe(true)
    expect(el().querySelector('.att-card--marked')).toBeTruthy()
    expect(el().querySelector('.att-status--marked')!.textContent).toContain('attendancecard.marked')
    expect(el().querySelector('.att-hint')).toBeNull()
    expect(el().querySelector('.att-icon')!.textContent).toContain('check_circle')
  })

  it('opens the help popup from the ? button', () => {
    el().querySelector<HTMLButtonElement>('.att-help')!.click()
    expect(dialog.open).toHaveBeenCalledWith(AttendanceHelperComponent, expect.objectContaining({ maxWidth: '1250px' }))
  })
})
