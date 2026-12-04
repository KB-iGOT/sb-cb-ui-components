import { Subject, of } from 'rxjs'
import { LiFormsPickerDialogComponent } from './li-forms-picker-dialog.component'
import { LiveInteractionResourceComponent } from '../live-interaction-resource/live-interaction-resource.component'

const form = (groupId: string) => ({
  groupId, programId: 'p', sessionId: 's', title: `Form ${groupId}`, createdBy: 'u', createdByName: 'User',
  createdOn: '2026-11-20T10:00:00Z', questionCount: 2, responseCount: 0, locked: false,
})

describe('LiFormsPickerDialogComponent', () => {
  let component: LiFormsPickerDialogComponent
  let service: { searchGroups: jest.Mock }
  let dialogRef: { close: jest.Mock }

  function create(data: any = { remainingSlots: 2 }, config: any = undefined) {
    service = { searchGroups: jest.fn(() => of({ totalCount: 25, items: [form('g1'), form('g2'), form('g3')] })) }
    dialogRef = { close: jest.fn() }
    component = new LiFormsPickerDialogComponent(dialogRef as any, data, service as any, config)
    component.ngOnInit()
  }

  it('searches My Organisation, page 0 of 10, when it opens', () => {
    create()
    expect(component.filters.map(f => f.label)).toEqual(['My Organisation'])
    expect(service.searchGroups).toHaveBeenCalledWith({ filter: 'MY_ORG', page: 0, limit: 10 })
    expect(component.items.length).toBe(3)
    expect(component.pageCount).toBe(3)
  })

  it('offers Created By Me first once its filter value is configured', () => {
    create({ remainingSlots: 1 }, { createdByMeFilter: 'ME' })
    expect(component.filters.map(f => f.label)).toEqual(['Created By Me', 'My Organisation'])
    expect(service.searchGroups).toHaveBeenCalledWith(expect.objectContaining({ filter: 'ME' }))
  })

  it('searches again from page 0 on a filter change, and on paging', () => {
    create({ remainingSlots: 1 }, { createdByMeFilter: 'ME' })
    component.goTo(2)
    expect(service.searchGroups).toHaveBeenLastCalledWith({ filter: 'ME', page: 2, limit: 10 })
    component.onFilter('MY_ORG')
    expect(service.searchGroups).toHaveBeenLastCalledWith({ filter: 'MY_ORG', page: 0, limit: 10 })
    component.goTo(9)
    expect(service.searchGroups).toHaveBeenCalledTimes(3)
  })

  it('has a cap for a finite number of free slots, and none for Infinity', () => {
    create({ remainingSlots: 2 })
    expect(component.hasCap).toBe(true)

    create({ remainingSlots: Infinity, attachedGroupIds: [] })
    expect(component.hasCap).toBe(false)
    component.items.forEach(item => component.toggle(item, true))
    expect(component.selected.size).toBe(3)
  })

  it('caps the selection at the free slots and skips forms already on the session', () => {
    create({ remainingSlots: 2, attachedGroupIds: ['g1'] })
    const [g1, g2, g3] = component.items
    expect(component.canSelect(g1)).toBe(false)
    component.toggle(g2, true)
    component.toggle(g3, true)
    expect(component.selected.size).toBe(2)
    component.toggle(g2, false)
    expect(component.selected.size).toBe(1)
  })

  it('stops at the cap', () => {
    create({ remainingSlots: 1 })
    const [g1, g2] = component.items
    component.toggle(g1, true)
    expect(component.canSelect(g2)).toBe(false)
    component.toggle(g2, true)
    expect(Array.from(component.selected.keys())).toEqual(['g1'])
  })

  it('returns the selection on Done, createNew on Create New, nothing on Close', () => {
    create()
    component.toggle(component.items[1], true)
    component.done()
    expect(dialogRef.close).toHaveBeenLastCalledWith({ action: 'done', forms: [form('g2')] })
    component.createNew()
    expect(dialogRef.close).toHaveBeenLastCalledWith({ action: 'createNew' })
    component.close()
    expect(dialogRef.close).toHaveBeenLastCalledWith(undefined)
  })

  it('shows gaps in a long page list', () => {
    create()
    component.totalCount = 200
    component.page = 10
    expect(component.pages).toEqual([0, null, 9, 10, 11, null, 19])
  })

  it('shows an error when the search fails', () => {
    create()
    service.searchGroups.mockReturnValue(new Subject<any>())
    const failing = new Subject<any>()
    service.searchGroups.mockReturnValue(failing)
    component.search()
    failing.error(new Error('x'))
    expect(component.loadError).toContain('Couldn\'t load')
    expect(component.items).toEqual([])
  })
})

describe('LiveInteractionResourceComponent', () => {
  let component: LiveInteractionResourceComponent
  let closed: Subject<any>
  let dialog: { open: jest.Mock }
  let read: Subject<any>
  let liService: { readGroup: jest.Mock }

  beforeEach(() => {
    closed = new Subject<any>()
    dialog = { open: jest.fn(() => ({ afterClosed: () => closed })) }
    read = new Subject<any>()
    liService = { readGroup: jest.fn(() => read) }
    component = new LiveInteractionResourceComponent(dialog as any, liService as any)
    component.programId = 'do_P1'
    component.sessionId = 'do_S1'
    component.remainingSlots = 2
    component.attachedGroupIds = ['g1']
  })

  it('opens the builder for Create New Interaction', () => {
    component.createNew()
    expect(component.builderOpen).toBe(true)
  })

  it('opens the picker with the free slots and attached forms, and passes picked forms on', () => {
    const picked: any[] = []
    component.formsPicked.subscribe((forms: any) => picked.push(forms))
    component.useExisting()
    expect(dialog.open.mock.calls[0][1].data).toEqual({ remainingSlots: 2, attachedGroupIds: ['g1'] })
    closed.next({ action: 'done', forms: [form('g2')] })
    expect(picked).toEqual([[form('g2')]])
  })

  it('opens the builder when the picker asks for Create New', () => {
    component.useExisting()
    closed.next({ action: 'createNew' })
    expect(component.builderOpen).toBe(true)
  })

  it('closes the builder once a form is saved or discarded', () => {
    const saved: any[] = []
    component.formSaved.subscribe((event: any) => saved.push(event))
    component.createNew()
    component.onSaved({ action: 'created', groupId: 'g5' } as any)
    expect(component.builderOpen).toBe(false)
    expect(saved.length).toBe(1)
    component.createNew()
    component.onCancelled()
    expect(component.builderOpen).toBe(false)
  })

  describe('editing an attached form', () => {
    const question = { questionId: 'q1', type: 'TEXT', mode: null, text: 'Why?', maxChars: 50 }

    function editGroup(groupId: string | null) {
      component.editGroupId = groupId
      component.ngOnChanges({ editGroupId: {} as any })
    }

    it('reads the form for the session and opens the builder on it', () => {
      editGroup('do_g1')
      expect(liService.readGroup).toHaveBeenCalledWith('do_P1', 'do_g1', 'do_S1')
      expect(component.loadingForm).toBe(true)
      expect(component.builderOpen).toBe(true)

      read.next({ groupId: 'do_g1', programId: 'do_P1', title: 'Warm up', description: 'd', updatedOn: 'u1', locked: false,
        questionCount: 1, questions: [question] })
      expect(component.loadingForm).toBe(false)
      expect(component.editForm).toEqual({ title: 'Warm up', description: 'd', updatedOn: 'u1', locked: false, questions: [question] })
    })

    it('passes on that the form is locked', () => {
      editGroup('do_g1')
      read.next({ groupId: 'do_g1', title: 'Warm up', locked: true, questionCount: 1, questions: [question] })
      expect(component.editForm && component.editForm.locked).toBe(true)
    })

    it('leaves the builder without a form when the read fails, so it shows its load error', () => {
      editGroup('do_g1')
      read.error(new Error('403'))
      expect(component.loadingForm).toBe(false)
      expect(component.builderOpen).toBe(true)
      expect(component.editForm).toBeNull()
    })

    it('does not offer Create New or Use Existing while editing', () => {
      editGroup('do_g1')
      component.builderOpen = false
      component.createNew()
      component.useExisting()
      expect(component.builderOpen).toBe(false)
      expect(dialog.open).not.toHaveBeenCalled()
    })

    it('closes the builder and drops a pending read when the edit ends', () => {
      editGroup('do_g1')
      editGroup(null)
      expect(component.builderOpen).toBe(false)
      expect(component.loadingForm).toBe(false)
      read.next({ title: 'late', questions: [] })
      expect(component.editForm).toBeNull()
    })
  })

  it('does nothing when the session is full', () => {
    component.remainingSlots = 0
    component.createNew()
    component.useExisting()
    expect(component.builderOpen).toBe(false)
    expect(dialog.open).not.toHaveBeenCalled()
  })
})
