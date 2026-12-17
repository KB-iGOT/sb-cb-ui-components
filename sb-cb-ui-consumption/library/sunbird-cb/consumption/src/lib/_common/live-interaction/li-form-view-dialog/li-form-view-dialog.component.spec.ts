import { Subject } from 'rxjs'
import { LiFormViewDialogComponent } from './li-form-view-dialog.component'

describe('LiFormViewDialogComponent', () => {
  let component: LiFormViewDialogComponent
  let read: Subject<any>
  let service: { readGroup: jest.Mock }
  let imageZoom: { showHover: jest.Mock, hideHover: jest.Mock, open: jest.Mock, close: jest.Mock }
  let dialogRef: { close: jest.Mock }
  const result = {
    groupId: 'g1', programId: 'p', sessionId: 's', title: 'Saved title', questionCount: 1,
    questions: [{ questionId: 'q1', type: 'SINGLE', mode: 'POLL', text: 'Q?' }],
  }

  function create(data: any = { programId: 'p', groupId: 'g1', sessionId: 's', title: 'Row name' }) {
    service = { readGroup: jest.fn(() => (read = new Subject<any>())) }
    imageZoom = { showHover: jest.fn(), hideHover: jest.fn(), open: jest.fn(), close: jest.fn() }
    dialogRef = { close: jest.fn() }
    component = new LiFormViewDialogComponent(dialogRef as any, data, service as any, imageZoom as any)
    component.ngOnInit()
  }

  it('reads the form from its own session, and shows the row name while loading', () => {
    create()
    expect(service.readGroup).toHaveBeenCalledWith('p', 'g1', 's')
    expect(component.loading).toBe(true)
    expect(component.title).toBe('Row name')
    read.next(result)
    expect(component.loading).toBe(false)
    expect(component.form).toBe(result)
    expect(component.title).toBe('Saved title')
  })

  it('reads with no session when none is given', () => {
    create({ programId: 'p', groupId: 'g1' })
    expect(service.readGroup).toHaveBeenCalledWith('p', 'g1', null)
    expect(component.title).toBe('Live Interaction')
  })

  it('says so when the read fails, and reads again on Retry', () => {
    create()
    read.error(new Error('500'))
    expect(component.loading).toBe(false)
    expect(component.error).toBe('Couldn\'t load this form\'s questions.')
    component.read()
    expect(service.readGroup).toHaveBeenCalledTimes(2)
    expect(component.error).toBe('')
    expect(component.loading).toBe(true)
  })

  it('closes on Close, and drops any image view and the read when it goes', () => {
    create()
    component.close()
    expect(dialogRef.close).toHaveBeenCalled()
    component.ngOnDestroy()
    expect(read.observers.length).toBe(0)
    expect(imageZoom.hideHover).toHaveBeenCalled()
    expect(imageZoom.close).toHaveBeenCalled()
  })
})
