import { Subject } from 'rxjs'
import { LiFormViewDialogComponent } from '../live-interaction/li-form-view-dialog/li-form-view-dialog.component'
import { SessionResource } from './models/session-resource.model'
import { SessionResourcesComponent } from './session-resources.component'
import { SessionResourceDataSource } from './tokens/session-resource.tokens'

describe('SessionResourcesComponent', () => {
  let component: SessionResourcesComponent
  let dataSource: { saveFileResource: jest.Mock, saveResources: jest.Mock }
  let dialogClosed: Subject<any>
  let dialog: { open: jest.Mock }
  let emitted: SessionResource[][]

  const html: SessionResource = { identifier: 'do_html', name: 'Agenda', type: 'html', artifactUrl: 'https://x/a.html', order: 1 }
  const li: SessionResource = { identifier: 'g1', groupId: 'g1', name: 'Warm up', type: 'liveInteraction', order: 2 }

  function create(resources: SessionResource[] = [], config: any = null) {
    dialogClosed = new Subject<any>()
    dialog = { open: jest.fn(() => ({ afterClosed: () => dialogClosed })) }
    dataSource = { saveFileResource: jest.fn(), saveResources: jest.fn(() => Promise.resolve()) }
    component = new SessionResourcesComponent(dialog as any, config, dataSource as unknown as SessionResourceDataSource)
    component.sessionId = 'do_session'
    component.programId = 'do_program'
    component.resources = resources
    component.ngOnChanges({ resources: {} as any })
    emitted = []
    component.resourcesChange.subscribe((list: SessionResource[]) => emitted.push(list))
  }

  it('keeps the compact control height unless the host sets one', () => {
    create()
    expect(component.controlHeight).toBeNull()
    create([], { controlHeight: 48 })
    expect(component.controlHeight).toBe('48px')
  })

  it('offers HTML and Live Interaction by default, in that order', () => {
    create()
    expect(component.types.map(type => type.label)).toEqual(['HTML', 'Live Interaction'])
  })

  it('offers only the types the host enables', () => {
    create([], { enabledTypes: ['liveInteraction', 'pdf'] })
    expect(component.types.map(type => type.key)).toEqual(['liveInteraction', 'pdf'])
  })

  it('narrows the dropdown to enabledTypes, in the config order, and offers all again for null', () => {
    create([], { enabledTypes: ['attachment', 'liveInteraction', 'mp4', 'url'] })
    component.enabledTypes = ['url', 'attachment']
    component.ngOnChanges({ enabledTypes: {} as any })
    expect(component.types.map(type => type.key)).toEqual(['attachment', 'url'])
    component.enabledTypes = null
    component.ngOnChanges({ enabledTypes: {} as any })
    expect(component.types.map(type => type.key)).toEqual(['attachment', 'liveInteraction', 'mp4', 'url'])
  })

  it('drops a chosen type that is no longer offered, but keeps editing a resource of that type', () => {
    create([html], { enabledTypes: ['html', 'url'] })
    component.onType('html')
    component.enabledTypes = ['url']
    component.ngOnChanges({ enabledTypes: {} as any })
    expect(component.selectedTypeKey).toBeNull()

    component.edit(html)
    component.enabledTypes = ['url']
    component.ngOnChanges({ enabledTypes: {} as any })
    expect(component.selectedTypeKey).toBe('html')
    expect(component.selectedType && component.selectedType.key).toBe('html')
  })

  it('lists resources in order, with their type labels', () => {
    create([li, html])
    expect(component.rows.map(row => [row.resource.identifier, row.typeLabel])).toEqual([['do_html', 'HTML'], ['g1', 'Live Interaction']])
    expect(component.rows.map(row => row.canEdit)).toEqual([true, true])
  })

  it('is full at 3 resources, and still lets one be edited', () => {
    create([html, li, { ...html, identifier: 'do_2', order: 3 }])
    expect(component.remainingSlots).toBe(0)
    expect(component.full).toBe(true)
    component.edit(component.list[0])
    expect(component.full).toBe(false)
    expect(component.selectedTypeKey).toBe('html')
  })

  it('takes its maximum from config', () => {
    create([html], { maxResources: 1 })
    expect(component.full).toBe(true)
  })

  it('adds a new file resource at the end and stores the list', async () => {
    create([li])
    component.onFileSaved({ ...html, order: 0 })
    await flush()

    const stored = [{ ...li, order: 1 }, { ...html, order: 2 }]
    expect(dataSource.saveResources).toHaveBeenCalledWith('do_session', stored)
    expect(emitted).toEqual([stored])
    expect(component.list).toEqual(stored)
  })

  it('replaces an edited file resource in place', async () => {
    create([html, li])
    component.edit(component.list[0])
    component.onFileSaved({ ...html, name: 'Day 1 agenda', order: 0 })
    await flush()

    expect(emitted[0].map(resource => [resource.name, resource.order])).toEqual([['Day 1 agenda', 1], ['Warm up', 2]])
    expect(component.editing).toBeNull()
  })

  it('attaches a form made in the builder, and renames it when updated', async () => {
    create([html])
    component.onFormSaved({ action: 'created', groupId: 'g9', programId: 'p', sessionId: 's', batchId: null, title: 'Quiz', questionCount: 1, updatedOn: 't' })
    await flush()
    expect(component.list[1]).toEqual({ identifier: 'g9', groupId: 'g9', name: 'Quiz', type: 'liveInteraction', order: 2 })

    component.onFormSaved({ action: 'updated', groupId: 'g9', programId: 'p', sessionId: 's', batchId: null, title: 'Quiz 2', questionCount: 1, updatedOn: 't' })
    await flush()
    expect(component.list.map(resource => resource.name)).toEqual(['Agenda', 'Quiz 2'])
  })

  it('attaches a form used as it is with the session that owns it, and offers no edit for it', async () => {
    create([html])
    component.onFormSaved({ action: 'used', groupId: 'g5', programId: 'p', sessionId: 'do_session', batchId: null, title: 'Poll',
      questionCount: 1, updatedOn: 't', sourceSessionId: 'do_other', sourceProgramId: 'do_other_program' })
    await flush()
    expect(component.list[1]).toEqual({ identifier: 'g5', groupId: 'g5', name: 'Poll', type: 'liveInteraction', order: 2,
      sourceSessionId: 'do_other', sourceProgramId: 'do_other_program' })

    const row = component.rows.find(item => item.resource.identifier === 'g5')!
    expect(row.showEdit).toBe(false)
    expect(row.canEdit).toBe(false)
    expect(row.canDelete).toBe(true)
    component.edit(component.list[1])
    expect(component.editing).toBeNull()
  })

  it('attaches picked forms up to the free slots, skipping ones already there', async () => {
    create([li])
    const form = (groupId: string) => ({ groupId, title: groupId } as any)
    component.onFormsPicked([form('g1'), form('g2'), form('g3'), form('g4')])
    await flush()

    expect(component.list.map(resource => resource.groupId)).toEqual(['g1', 'g2', 'g3'])
  })

  it('deletes after confirmation only', async () => {
    create([html, li])
    component.remove(html)
    dialogClosed.next(false)
    await flush()
    expect(dataSource.saveResources).not.toHaveBeenCalled()

    component.remove(html)
    dialogClosed.next(true)
    await flush()
    expect(emitted[0]).toEqual([{ ...li, order: 1 }])
  })

  describe('the delete prompt', () => {
    const prompt = () => dialog.open.mock.calls[0][1].data
    const confirmLabel = () => prompt().buttons[1].text

    it('asks to delete a file resource from the session', () => {
      create([html])
      component.remove(html)
      expect(prompt().description).toBe('Delete "Agenda" from this session?')
      expect(confirmLabel()).toBe('Delete')
    })

    it('says a Live Interaction the host deletes with its row is deleted permanently', () => {
      create([li])
      ;(dataSource as any).deletesPermanently = jest.fn(() => true)
      component.remove(li)
      expect((dataSource as any).deletesPermanently).toHaveBeenCalledWith('do_session', li)
      expect(prompt().description).toBe('This live interaction "Warm up" will be deleted permanently. This can\'t be undone.')
      expect(confirmLabel()).toBe('Delete')
    })

    it('says a Live Interaction from another session is only removed from this one', () => {
      const used = { ...li, sourceSessionId: 'do_other' }
      create([used])
      ;(dataSource as any).deletesPermanently = jest.fn(() => false)
      component.remove(used)
      expect(prompt().description)
        .toBe('This live interaction "Warm up" will be removed from this session. The live interaction itself will not be deleted.')
      expect(confirmLabel()).toBe('Remove')
    })

    it('says removed when the host deletes nothing for good', () => {
      create([li])
      component.remove(li)
      expect(confirmLabel()).toBe('Remove')
    })
  })

  it('marks every picked form as attached: its owning session, else this one, and no edit for any', async () => {
    create()
    component.onFormsPicked([
      { groupId: 'g1', title: 'Other', sessionId: 'do_other', programId: 'do_other_program' } as any,
      { groupId: 'g2', title: 'Own', sessionId: 'do_session' } as any,
      { groupId: 'g3', title: 'Unknown' } as any,
    ])
    await flush()
    expect(component.list.map(item => item.sourceSessionId)).toEqual(['do_other', 'do_session', 'do_session'])
    expect(component.list.map(item => item.sourceProgramId)).toEqual(['do_other_program', 'do_program', 'do_program'])
    expect(component.rows.map(row => row.showEdit)).toEqual([false, false, false])
  })

  it('never gives a form from another session this program: it may belong to another one', async () => {
    create()
    component.onFormsPicked([{ groupId: 'g4', title: 'Other, program unknown', sessionId: 'do_other' } as any])
    await flush()
    component.onFormSaved({ action: 'used', groupId: 'g5', programId: 'do_program', sessionId: 'do_session', batchId: null, title: 'Poll',
      questionCount: 1, updatedOn: 't', sourceSessionId: 'do_other' })
    await flush()
    expect(component.list.map(item => [item.sourceSessionId, item.sourceProgramId]))
      .toEqual([['do_other', undefined], ['do_other', undefined]])
  })

  it('offers no edit for a form used as it is from the same session (a batch session shares the session id)', async () => {
    create()
    component.onFormSaved({ action: 'used', groupId: 'g6', programId: 'p', sessionId: 'do_session', batchId: 'b1', title: 'Shared',
      questionCount: 1, updatedOn: 't', sourceSessionId: 'do_session' })
    await flush()
    component.onFormSaved({ action: 'used', groupId: 'g7', programId: 'p', sessionId: 'do_session', batchId: 'b1', title: 'No owner',
      questionCount: 1, updatedOn: 't', sourceSessionId: null })
    await flush()
    expect(component.list.map(item => item.sourceSessionId)).toEqual(['do_session', 'do_session'])
    for (const row of component.rows) {
      expect(row.showEdit).toBe(false)
      expect(row.canEdit).toBe(false)
      expect(row.canDelete).toBe(true)
    }
  })

  it('asks the host to remove what goes with a resource, then stores the list without it', async () => {
    create([html, li])
    const calls: string[] = []
    ;(dataSource as any).removeResource = jest.fn(async (_id: string, resource: SessionResource) => {
      calls.push(`remove ${resource.identifier}`)
    })
    dataSource.saveResources.mockImplementation(async () => { calls.push('save') })

    component.remove(li)
    dialogClosed.next(true)
    await flush()

    expect((dataSource as any).removeResource).toHaveBeenCalledWith('do_session', li)
    expect(calls).toEqual(['remove g1', 'save'])
    expect(component.list).toEqual([html])
  })

  it('keeps the resource, and does not store the list, when the host cannot remove it', async () => {
    create([html, li])
    const errors: any[] = []
    component.error.subscribe((error: any) => errors.push(error))
    ;(dataSource as any).removeResource = jest.fn(() => Promise.reject(new Error('locked')))

    component.remove(li)
    dialogClosed.next(true)
    await flush()

    expect(dataSource.saveResources).not.toHaveBeenCalled()
    expect(component.list).toEqual([html, li])
    expect(component.saving).toBe(false)
    expect(component.saveError).toBe('Couldn\'t delete "Warm up". Please try again.')
    expect(errors[0].step).toBe('removeResource')
  })

  it('keeps the list and shows an error when storing fails', async () => {
    create([html])
    const errors: any[] = []
    component.error.subscribe((error: any) => errors.push(error))
    dataSource.saveResources.mockReturnValue(Promise.reject(new Error('nope')))

    component.onFormSaved({ action: 'created', groupId: 'g9', programId: 'p', sessionId: 's', batchId: null, title: 'Quiz', questionCount: 1, updatedOn: 't' })
    await flush()

    expect(component.list).toEqual([html])
    expect(component.saveError).toContain('Couldn\'t save')
    expect(errors[0].step).toBe('addLiveInteraction')
    expect(emitted).toEqual([])
  })

  it('does not edit legacy rows', () => {
    create([{ ...html, readonly: true }, li])
    expect(component.rows.map(row => row.canEdit)).toEqual([false, true])
    expect(component.rows.map(row => row.showEdit)).toEqual([false, true])
    component.edit(component.list[0])
    expect(component.editing).toBeNull()
  })

  it('shows a Live Interaction\'s questions read-only, read for this program and session first', () => {
    create([html, li, { identifier: 'g2', groupId: 'g2', name: 'Quiz', type: 'liveInteraction', order: 3, sourceSessionId: 'do_other' }])
    component.view(component.list[0])
    expect(dialog.open).not.toHaveBeenCalled()

    component.view(component.list[1])
    expect(dialog.open.mock.calls[0][0]).toBe(LiFormViewDialogComponent)
    expect(dialog.open.mock.calls[0][1].data).toEqual({ programId: 'do_program', groupId: 'g1', sessionId: 'do_session', title: 'Warm up' })

    component.view(component.list[2])
    expect(dialog.open.mock.calls[1][1].data).toEqual({ programId: 'do_program', groupId: 'g2', sessionId: 'do_session', title: 'Quiz' })
    expect(component.editing).toBeNull()
  })

  it('reads a used Live Interaction with the program and session it came from only when this one\'s are not set', () => {
    create([{ identifier: 'g2', groupId: 'g2', name: 'Quiz', type: 'liveInteraction', order: 1, sourceSessionId: 'do_other',
      sourceProgramId: 'do_other_program' }])
    component.programId = ''
    component.sessionId = ''
    component.view(component.list[0])
    expect(dialog.open.mock.calls[0][1].data)
      .toEqual({ programId: 'do_other_program', groupId: 'g2', sessionId: 'do_other', title: 'Quiz' })
  })

  it('reads a used Live Interaction where it came from in the batch flow while the batch is not created yet', () => {
    create([{ identifier: 'g2', groupId: 'g2', name: 'Quiz', type: 'liveInteraction', order: 1, sourceSessionId: 'do_other',
      sourceProgramId: 'do_other_program' }])
    component.showCreatorLiveInteractions = true
    component.batchId = null
    component.view(component.list[0])
    expect(dialog.open.mock.calls[0][1].data)
      .toEqual({ programId: 'do_other_program', groupId: 'g2', sessionId: 'do_other', title: 'Quiz' })
  })

  it('reads a used Live Interaction for this program and session outside the batch flow', () => {
    create([{ identifier: 'g2', groupId: 'g2', name: 'Quiz', type: 'liveInteraction', order: 1, sourceSessionId: 'do_other',
      sourceProgramId: 'do_other_program' }])
    component.showCreatorLiveInteractions = false
    component.batchId = null
    component.view(component.list[0])
    expect(dialog.open.mock.calls[0][1].data)
      .toEqual({ programId: 'do_program', groupId: 'g2', sessionId: 'do_session', title: 'Quiz' })
  })

  it('reads a used Live Interaction for this program and session once the batch exists', () => {
    create([{ identifier: 'g2', groupId: 'g2', name: 'Quiz', type: 'liveInteraction', order: 1, sourceSessionId: 'do_other',
      sourceProgramId: 'do_other_program' }])
    component.showCreatorLiveInteractions = true
    component.batchId = 'do_batch'
    component.view(component.list[0])
    expect(dialog.open.mock.calls[0][1].data)
      .toEqual({ programId: 'do_program', groupId: 'g2', sessionId: 'do_session', title: 'Quiz' })
  })

  it('edits a Live Interaction row by its group id, and renames the row on Update', async () => {
    create([html, { identifier: 'do_g1', name: 'Warm up', type: 'liveInteraction', order: 2 }])
    component.edit(component.list[1])
    expect(component.selectedTypeKey).toBe('liveInteraction')
    expect(component.editingGroupId).toBe('do_g1')

    component.onFormSaved({ action: 'updated', groupId: 'do_g1', programId: 'p', sessionId: 's', batchId: null, title: 'Warm up 2',
      questionCount: 2, updatedOn: 't' })
    expect(component.editingGroupId).toBeNull()
    await flush()
    expect(component.list.map(resource => [resource.identifier, resource.name])).toEqual([['do_html', 'Agenda'], ['do_g1', 'Warm up 2']])
    expect(dataSource.saveResources).toHaveBeenCalledTimes(1)
  })

  it('puts the copy of a locked form in its row when it is saved as a template', async () => {
    create([html, li])
    component.edit(component.list[1])
    component.onFormSaved({ action: 'created', groupId: 'g7', programId: 'p', sessionId: 's', batchId: null, title: 'Warm up (copy)',
      questionCount: 2, updatedOn: 't' })
    await flush()
    expect(component.list).toEqual([
      html,
      { identifier: 'g7', groupId: 'g7', name: 'Warm up (copy)', type: 'liveInteraction', order: 2 },
    ])
  })

  it('ends the Live Interaction edit when the editor is cancelled', () => {
    create([li])
    component.edit(li)
    component.onEditorCancelled()
    expect(component.editingGroupId).toBeNull()
  })

  it('is read-only when disabled', () => {
    create([html])
    component.disabled = true
    component.ngOnChanges({ resources: {} as any })
    expect(component.rows[0].canEdit).toBe(false)
    expect(component.rows[0].canDelete).toBe(false)
    component.remove(html)
    expect(dialog.open).not.toHaveBeenCalled()
  })

  describe('for the Program Coordinator', () => {
    const pcConfig = {
      enabledTypes: ['attachment', 'liveInteraction', 'mp4', 'mp3', 'url', 'html'],
      labels: { attachment: 'Attachments (pdf, doc)', mp4: 'Video (mp4)', mp3: 'Audio (mp3)', html: 'HTML' },
      maxResources: Infinity,
    }
    const creatorHtml: SessionResource = { identifier: 'do_c1', name: 'Creator agenda', type: 'html', order: 1, addedBy: 'Content Creator' }
    const creatorLi: SessionResource = { identifier: 'cg1', groupId: 'cg1', name: 'Creator poll', type: 'liveInteraction', order: 2, addedBy: 'Content Creator' }
    const pcUrl: SessionResource = { identifier: 'url-1', name: 'Reading list', type: 'url', artifactUrl: 'https://x', order: 1, addedBy: 'Program Coordinator' }
    const pcLi: SessionResource = { identifier: 'g7', groupId: 'g7', name: 'PC quiz', type: 'liveInteraction', order: 2, addedBy: 'Program Coordinator' }

    function createPc(resources: SessionResource[], locked: SessionResource[] = [], liFirst = false) {
      create(resources, pcConfig)
      component.lockedResources = locked
      component.liveInteractionFirst = liFirst
      component.ngOnChanges({ lockedResources: {} as any, liveInteractionFirst: {} as any })
    }

    it('offers the enabled types in the host order, with the host labels', () => {
      createPc([])
      expect(component.types.map(type => type.label))
        .toEqual(['Attachments (pdf, doc)', 'Live Interaction', 'Video (mp4)', 'Audio (mp3)', 'URL', 'HTML'])
    })

    it('labels table rows with the host labels', () => {
      createPc([{ ...html, type: 'mp4' }])
      expect(component.rows[0].typeLabel).toBe('Video (mp4)')
    })

    it('has no cap with Infinity', () => {
      createPc([pcUrl, pcLi])
      expect(component.max).toBe(Infinity)
      expect(component.full).toBe(false)
    })

    it('shows locked rows first, without edit or delete, outside the cap', () => {
      create([pcUrl], { ...pcConfig, maxResources: 1 })
      component.lockedResources = [creatorHtml]
      component.ngOnChanges({ lockedResources: {} as any })

      expect(component.rows.map(row => row.resource.identifier)).toEqual(['do_c1', 'url-1'])
      expect(component.rows[0].canEdit).toBe(false)
      expect(component.rows[0].showEdit).toBe(false)
      expect(component.rows[0].canDelete).toBe(false)
      expect(component.rows[0].deleteHint).toContain('content creator')
      expect(component.rows[1].canEdit).toBe(true)
      expect(component.rows[1].showEdit).toBe(true)
      expect(component.remainingSlots).toBe(0)

      component.edit(creatorHtml)
      expect(component.editing).toBeNull()
      component.remove(creatorHtml)
      expect(dialog.open).not.toHaveBeenCalled()
    })

    it('never stores locked rows, and does not attach their forms again', async () => {
      createPc([pcUrl], [creatorLi])
      expect(component.attachedGroupIds).toEqual(['cg1'])

      component.onFormsPicked([{ groupId: 'cg1', title: 'again' } as any, { groupId: 'g2', title: 'New' } as any])
      await flush()

      expect(dataSource.saveResources.mock.calls[0][1].map((r: SessionResource) => r.identifier)).toEqual(['url-1', 'g2'])
    })

    it('hands the picker the creator\'s Live Interactions only when the host asks', () => {
      const creatorLiOther: SessionResource = { ...creatorLi, identifier: 'cg2', groupId: 'cg2', name: 'Other poll', sourceSessionId: 'do_template' }
      createPc([pcLi], [creatorHtml, creatorLi, creatorLiOther])
      expect(component.creatorForms).toBeNull()

      component.showCreatorLiveInteractions = true
      component.ngOnChanges({ showCreatorLiveInteractions: {} as any })
      expect(component.creatorForms).toEqual([
        expect.objectContaining({ groupId: 'cg1', programId: 'do_program', sessionId: 'do_session', title: 'Creator poll',
          createdByName: 'Content Creator' }),
        expect.objectContaining({ groupId: 'cg2', sessionId: 'do_template', title: 'Other poll' }),
      ])

      component.lockedResources = [creatorHtml]
      component.ngOnChanges({ lockedResources: {} as any })
      expect(component.creatorForms).toEqual([])
    })

    it('lists Live Interaction first: creator rows, then the PC rows in order', () => {
      createPc([pcUrl, pcLi], [creatorHtml, creatorLi], true)
      expect(component.rows.map(row => row.resource.identifier)).toEqual(['cg1', 'g7', 'do_c1', 'url-1'])
    })

    it('adds a url resource from the link editor, and updates it in place', async () => {
      createPc([pcLi])
      component.onType('url')
      expect(component.selectedType!.editor).toBe('link')
      component.onLinkSaved({ title: 'Reading list', url: 'https://example.com' })
      await flush()

      const added = component.list[1]
      expect(added).toEqual(expect.objectContaining({ name: 'Reading list', type: 'url', artifactUrl: 'https://example.com', order: 2 }))
      expect(added.identifier).toMatch(/^url-/)

      component.edit(added)
      component.onLinkSaved({ title: 'Reading list 2', url: 'https://example.org' })
      await flush()
      expect(component.list[1]).toEqual(expect.objectContaining({ identifier: added.identifier, name: 'Reading list 2', artifactUrl: 'https://example.org' }))
    })

    it('hides only the editor when it cannot add', () => {
      createPc([pcUrl])
      component.canAdd = false
      expect(component.showEditor).toBe(false)
      expect(component.rows[0].canDelete).toBe(true)
    })

    it('rebuilds the rows when it is disabled', () => {
      createPc([pcUrl], [creatorHtml])
      component.disabled = true
      component.ngOnChanges({ disabled: {} as any })
      expect(component.rows.map(row => [row.canEdit, row.canDelete])).toEqual([[false, false], [false, false]])
      expect(component.showEditor).toBe(false)
    })
  })
})

/** lets the awaited data source calls settle */
function flush(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve))
}
