import { Subject, of } from 'rxjs'
import { LiFormsPickerDialogComponent } from './li-forms-picker-dialog.component'
import { LiveInteractionResourceComponent } from '../live-interaction-resource/live-interaction-resource.component'

const form = (groupId: string) => ({
  groupId, programId: 'p', sessionId: 's', title: `Form ${groupId}`, createdBy: 'u', createdByName: 'User',
  createdOn: '2026-11-20T10:00:00Z', questionCount: 2, responseCount: 0, locked: false,
})

describe('LiFormsPickerDialogComponent', () => {
  let component: LiFormsPickerDialogComponent
  let service: { searchGroups: jest.Mock, readGroup: jest.Mock }
  let read: Subject<any>
  let imageZoom: { showHover: jest.Mock, hideHover: jest.Mock, open: jest.Mock, close: jest.Mock }
  let dialogRef: { close: jest.Mock }

  const target = { programId: 'do_T', sessionId: 'do_TS', batchId: null }

  function create(data: any = { remainingSlots: 2, target }) {
    read = new Subject<any>()
    service = {
      searchGroups: jest.fn(() => of({ totalCount: 25, items: [form('g1'), form('g2'), form('g3')] })),
      readGroup: jest.fn(() => read),
    }
    dialogRef = { close: jest.fn() }
    imageZoom = { showHover: jest.fn(), hideHover: jest.fn(), open: jest.fn(), close: jest.fn() }
    component = new LiFormsPickerDialogComponent(dialogRef as any, data, service as any, imageZoom as any)
    component.ngOnInit()
  }

  it('searches page 0 of 10, with no filter, when it opens', () => {
    create()
    expect(service.searchGroups).toHaveBeenCalledWith({ page: 0, limit: 10 })
    expect(component.items.length).toBe(3)
    expect(component.pageCount).toBe(3)
  })

  describe('expanding a form', () => {
    const questions = [
      { questionId: 'q1', type: 'SINGLE', mode: 'POLL', text: '<p>How <b>confident</b>?</p>' },
      { questionId: 'q2', type: 'WORD_CLOUD', mode: null, text: 'One word' },
    ]

    it('reads the form for its program and session, once', () => {
      create()
      component.toggleExpanded(form('g1'))
      expect(service.readGroup).toHaveBeenCalledWith('p', 'g1', 's')
      expect(component.details.get('g1')).toEqual({ loading: true, error: '', form: null })

      read.next({ groupId: 'g1', title: 'Form g1', questionCount: 2, locked: true, questions })
      expect(component.details.get('g1')).toEqual(expect.objectContaining({ loading: false, error: '' }))
      expect(component.details.get('g1')!.form!.questions.length).toBe(2)

      component.toggleExpanded(form('g1'))
      component.toggleExpanded(form('g1'))
      expect(component.expandedGroupId).toBe('g1')
      expect(service.readGroup).toHaveBeenCalledTimes(1)
    })

    it('shows a failed read, and reads again on Retry or when expanded again', () => {
      create()
      component.toggleExpanded(form('g2'))
      read.error(new Error('403'))
      expect(component.details.get('g2')).toEqual({ loading: false, error: 'Couldn\'t load this form\'s questions.', form: null })

      read = new Subject<any>()
      service.readGroup.mockReturnValue(read)
      component.readDetails(form('g2'))
      expect(service.readGroup).toHaveBeenCalledTimes(2)
      // still loading: expanding again does not read again
      component.toggleExpanded(form('g2'))
      component.toggleExpanded(form('g2'))
      expect(service.readGroup).toHaveBeenCalledTimes(2)

      read.error(new Error('500'))
      component.toggleExpanded(form('g2'))
      component.toggleExpanded(form('g2'))
      expect(service.readGroup).toHaveBeenCalledTimes(3)
    })

    it('does not read when a row is collapsed', () => {
      create()
      component.expandedGroupId = 'g3'
      component.toggleExpanded(form('g3'))
      expect(component.expandedGroupId).toBeNull()
      expect(service.readGroup).not.toHaveBeenCalled()
    })

  })

  it('searches again on paging, within the pages there are', () => {
    create({ remainingSlots: 1 })
    component.goTo(2)
    expect(service.searchGroups).toHaveBeenLastCalledWith({ page: 2, limit: 10 })
    component.goTo(9)
    expect(service.searchGroups).toHaveBeenCalledTimes(2)
  })

  it('marks forms the session already has', () => {
    create({ remainingSlots: 2, attachedGroupIds: ['g1'] })
    expect(component.items.map(item => component.isAttached(item))).toEqual([true, false, false])
  })

  it('makes a form the session already has view-only: neither Edit nor Use acts on it', () => {
    create({ remainingSlots: 2, attachedGroupIds: ['g1'], target })
    const read = { groupId: 'g1', programId: 'p', sessionId: 's', title: 'Form g1', questionCount: 0, locked: false, questions: [] }
    component.edit(form('g1'), read as any)
    component.useTemplate(form('g1'), read as any)
    expect(dialogRef.close).not.toHaveBeenCalled()
  })

  describe('Edit Interaction and Use Interaction', () => {
    const read = (locked: boolean) => ({ groupId: 'g2', programId: 'p', sessionId: 's', title: 'Form g2', questionCount: 0, locked, questions: [] })

    it('Edit closes with the form, even one with responses, to change a copy of it', () => {
      create()
      component.edit(form('g2'), read(true) as any)
      expect(dialogRef.close).toHaveBeenLastCalledWith({ action: 'edit', form: form('g2'), read: read(true) })
    })

    it('Use attaches the form itself, with its own session as the source; no copy API, no Title Change', () => {
      create({ remainingSlots: 2, target: { programId: 'do_T', sessionId: 'do_TS', batchId: 'b1' } })
      component.useTemplate(form('g2'), { ...read(true), updatedOn: 'u2', questionCount: 3 } as any)
      expect(dialogRef.close).toHaveBeenLastCalledWith({ action: 'used', saved: {
        action: 'used', groupId: 'g2', programId: 'p', sessionId: 'do_TS', batchId: 'b1', title: 'Form g2',
        questionCount: 3, updatedOn: 'u2', sourceSessionId: 's', sourceProgramId: 'p',
      } })
    })
  })

  it('closes any image view when the dialog goes', () => {
    create()
    component.ngOnDestroy()
    expect(imageZoom.hideHover).toHaveBeenCalled()
    expect(imageZoom.close).toHaveBeenCalled()
  })

  it('returns createNew on Create New, nothing on Close', () => {
    create()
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

  describe('with the content creator\'s forms (Program Coordinator, BP Program Trainer)', () => {
    const creator = [form('c1'), form('c2')]
    const readC1 = { groupId: 'c1', programId: 'p', sessionId: 's', title: 'Form c1', questionCount: 0, locked: false, questions: [] }

    it('opens on Your contents (searched), and lists the creator\'s forms on their tab without searching again', () => {
      create({ remainingSlots: 2, target, creatorForms: creator })
      expect(component.hasTabs).toBe(true)
      expect(component.tab).toBe('mine')
      expect(service.searchGroups).toHaveBeenCalledTimes(1)
      expect(component.rows.map(row => row.groupId)).toEqual(['g1', 'g2', 'g3'])

      component.toggleExpanded(form('g1'))
      component.selectTab('creator')
      expect(component.expandedGroupId).toBeNull()
      expect(imageZoom.hideHover).toHaveBeenCalled()
      expect(component.rows.map(row => row.groupId)).toEqual(['c1', 'c2'])
      expect(component.rowOffset).toBe(0)

      component.selectTab('mine')
      expect(service.searchGroups).toHaveBeenCalledTimes(1)
      expect(component.rows.map(row => row.groupId)).toEqual(['g1', 'g2', 'g3'])
    })

    it('offers Edit Interaction only on the creator\'s tab, even for a form the session already shows', () => {
      create({ remainingSlots: 2, target, creatorForms: creator, attachedGroupIds: ['c1'] })
      component.selectTab('creator')
      expect(component.canEdit(form('c1'))).toBe(true)
      expect(component.canUse(form('c1'))).toBe(false)
      expect(component.canUse(form('c2'))).toBe(false)

      component.useTemplate(form('c1'), readC1 as any)
      expect(dialogRef.close).not.toHaveBeenCalled()
      component.edit(form('c1'), readC1 as any)
      expect(dialogRef.close).toHaveBeenCalledWith({ action: 'edit', form: form('c1'), read: readC1 })
    })

    it('keeps Your contents as it was: an attached form stays view-only there', () => {
      create({ remainingSlots: 2, target, creatorForms: creator, attachedGroupIds: ['g1'] })
      expect(component.canEdit(form('g1'))).toBe(false)
      expect(component.canUse(form('g1'))).toBe(false)
      expect(component.canEdit(form('g2'))).toBe(true)
      expect(component.canUse(form('g2'))).toBe(true)
    })

    it('shows the tabs with an empty creator list, opening on Your contents', () => {
      create({ remainingSlots: 2, target, creatorForms: [] })
      expect(component.hasTabs).toBe(true)
      expect(component.tab).toBe('mine')
      expect(service.searchGroups).toHaveBeenCalledTimes(1)
      component.selectTab('creator')
      expect(component.rows).toEqual([])
    })

    it('has no tabs without them, and never shows the creator\'s tab', () => {
      create()
      expect(component.hasTabs).toBe(false)
      component.selectTab('creator')
      expect(component.tab).toBe('mine')
    })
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

  it('opens the picker with the free slots and attached forms', () => {
    component.useExisting()
    expect(dialog.open.mock.calls[0][1].data).toEqual({ remainingSlots: 2, attachedGroupIds: ['g1'],
      target: { programId: 'do_P1', sessionId: 'do_S1', batchId: null } })
    closed.next(undefined)
    expect(component.builderOpen).toBe(false)
  })

  it('hands the picker the content creator\'s forms when given', () => {
    const creator = [{ groupId: 'c1', programId: 'do_P1', sessionId: 'do_S1', title: 'Creator form', createdBy: '',
      createdByName: 'Content Creator', createdOn: '', questionCount: 0, responseCount: 0, locked: false }]
    component.creatorForms = creator
    component.useExisting()
    expect(dialog.open.mock.calls[0][1].data.creatorForms).toBe(creator)
  })

  it('opens the builder when the picker asks for Create New', () => {
    component.useExisting()
    closed.next({ action: 'createNew' })
    expect(component.builderOpen).toBe(true)
    expect(component.builderForm).toBeNull()
    expect(component.submitLabel).toBeNull()
  })

  describe('a form from the picker', () => {
    const question = { questionId: 'q1', type: 'SINGLE', mode: 'GRADED', text: '<p>Pick</p>',
      options: [{ id: 'o1', text: 'A' }, { id: 'o2', text: 'B' }], correctOptionIds: ['o2'] }
    const read = { groupId: 'g7', programId: 'do_P2', sessionId: 'do_S2', title: 'Warm up', description: 'd',
      updatedOn: 'u7', locked: false, questionCount: 1, questions: [question] }

    it('Edit Interaction opens the builder on a copy, to Create as a new form of this session', () => {
      component.useExisting()
      closed.next({ action: 'edit', form: form('g7'), read: { ...read, locked: true } })
      expect(component.builderOpen).toBe(true)
      expect(component.submitLabel).toBe('Create')
      const { questionId, ...withoutId } = question
      expect(component.builderForm).toEqual({ title: 'Warm up (Copy)', description: 'd', questions: [withoutId] })
    })

    it('Use Interaction attaches the form the picker hands back as it is', () => {
      const saved: any[] = []
      component.formSaved.subscribe((event: any) => saved.push(event))
      component.useExisting()
      const copy = { action: 'used', groupId: 'g7', programId: 'do_P1', sessionId: 'do_S1', batchId: null,
        title: 'Warm up', questionCount: 1, updatedOn: 'u7', sourceSessionId: 'do_S0' }
      closed.next({ action: 'used', saved: copy })
      expect(saved).toEqual([copy])
      expect(component.builderOpen).toBe(false)
    })

    it('Use Interaction closes a draft left open in the builder, so the copy is not shown for editing', () => {
      component.useExisting()
      closed.next({ action: 'edit', form: form('g7'), read })
      expect(component.builderOpen).toBe(true)

      component.useExisting()
      closed.next({ action: 'used', saved: { action: 'used', groupId: 'g9', title: 'Warm up' } })
      expect(component.builderOpen).toBe(false)
      expect(component.picked).toBeNull()
      expect(component.builderForm).toBeNull()
    })

    it('is dropped once saved, cancelled, or on Create New', () => {
      const saved: any[] = []
      component.formSaved.subscribe((event: any) => saved.push(event))
      component.useExisting()
      closed.next({ action: 'edit', form: form('g7'), read })
      component.onSaved({ action: 'created', groupId: 'g8' } as any)
      expect(component.picked).toBeNull()
      expect(saved).toEqual([{ action: 'created', groupId: 'g8' }])

      component.useExisting()
      closed.next({ action: 'edit', form: form('g7'), read })
      component.createNew()
      expect(component.builderForm).toBeNull()
      expect(component.builderOpen).toBe(true)
    })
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

    it('reads a form attached from another session with this session first, and tells the builder its own', () => {
      component.editSessionId = 'do_S0'
      editGroup('do_g1')
      expect(liService.readGroup).toHaveBeenCalledWith('do_P1', 'do_g1', 'do_S1')
      expect(component.formSessionId).toBe('do_S0')
    })

    it('reads with the session it was attached from only when this session is not set', () => {
      component.sessionId = ''
      component.editSessionId = 'do_S0'
      editGroup('do_g1')
      expect(liService.readGroup).toHaveBeenCalledWith('do_P1', 'do_g1', 'do_S0')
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
