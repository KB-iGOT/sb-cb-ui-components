import { Subject } from 'rxjs'
import { LiCopyTitleDialogComponent } from './li-copy-title-dialog.component'
import { LiveInteractionApiError } from '../services/live-interaction.service'

describe('LiCopyTitleDialogComponent', () => {
  const copy = { programId: 'p', sessionId: 's', groupId: 'g2', target: { programId: 'do_T', sessionId: 'do_TS', batchId: null } }
  let component: LiCopyTitleDialogComponent
  let copied: Subject<any>
  let service: { copyGroup: jest.Mock }
  let dialogRef: { close: jest.Mock }

  function create(data: any = {}) {
    copied = new Subject<any>()
    service = { copyGroup: jest.fn(() => copied) }
    dialogRef = { close: jest.fn() }
    component = new LiCopyTitleDialogComponent(dialogRef as any, { copy, title: 'Warm up', ...data }, service as any)
  }

  it('starts with the source title, as it is', () => {
    create()
    expect(component.title).toBe('Warm up')
    expect(component.titleValid).toBe(true)
  })

  it('copies with the title given, then closes with the new form', () => {
    create()
    component.title = '  Warm up, batch 2 '
    component.create()
    expect(service.copyGroup).toHaveBeenCalledWith({ ...copy, title: 'Warm up, batch 2' })
    expect(component.saving).toBe(true)
    component.create()
    expect(service.copyGroup).toHaveBeenCalledTimes(1)

    copied.next({ groupId: 'g9', sourceGroupId: 'g2', programId: 'do_T', sessionId: 'do_TS', batchId: null,
      questionCount: 3, updatedOn: 'u9' })
    expect(dialogRef.close).toHaveBeenCalledWith({
      action: 'created', groupId: 'g9', programId: 'do_T', sessionId: 'do_TS', batchId: null, title: 'Warm up, batch 2',
      questionCount: 3, updatedOn: 'u9',
    })
  })

  it('does not copy without a valid title', () => {
    create({ titleMinLength: 10, titlePattern: '^[A-Za-z ]*$', titlePatternError: 'Letters only' })
    component.title = 'Short'
    component.create()
    expect(component.titleError).toBe('Use at least 10 characters')
    component.title = 'Warm up 2 and more'
    expect(component.titleError).toBe('Letters only')
    component.title = '   '
    expect(component.titleError).toBe('Enter a resource title')
    component.create()
    expect(service.copyGroup).not.toHaveBeenCalled()
  })

  it('shows why the copy failed and stays open', () => {
    create()
    component.create()
    copied.error(new LiveInteractionApiError('RTS_RESOURCE_LIMIT_REACHED', 409))
    expect(component.saving).toBe(false)
    expect(component.error).toBe('This session can\'t take more resources.')
    expect(dialogRef.close).not.toHaveBeenCalled()

    copied = new Subject<any>()
    service.copyGroup.mockReturnValue(copied)
    component.create()
    expect(component.error).toBe('')
    copied.error(new LiveInteractionApiError('RTS_FORBIDDEN', 403))
    expect(component.error).toBe('You can\'t add this interaction here.')
  })

  it('closes with nothing on Cancel, but not while copying', () => {
    create()
    component.create()
    component.cancel()
    expect(dialogRef.close).not.toHaveBeenCalled()
    copied.error(new Error('x'))
    expect(component.error).toBe('Couldn\'t add this interaction. Please try again.')
    component.cancel()
    expect(dialogRef.close).toHaveBeenCalledWith(undefined)
  })
})
