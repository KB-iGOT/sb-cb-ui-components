import { Subject } from 'rxjs'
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

  it('offers HTML and Live Interaction by default, in that order', () => {
    create()
    expect(component.types.map(type => type.label)).toEqual(['HTML', 'Live Interaction'])
  })

  it('offers only the types the host enables', () => {
    create([], { enabledTypes: ['liveInteraction', 'pdf'] })
    expect(component.types.map(type => type.key)).toEqual(['liveInteraction', 'pdf'])
  })

  it('lists resources in order, with their type labels', () => {
    create([li, html])
    expect(component.rows.map(row => [row.resource.identifier, row.typeLabel])).toEqual([['do_html', 'HTML'], ['g1', 'Live Interaction']])
    expect(component.rows.map(row => row.canEdit)).toEqual([true, false])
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

  it('does not edit legacy or Live Interaction rows', () => {
    create([{ ...html, readonly: true }, li])
    expect(component.rows.map(row => row.canEdit)).toEqual([false, false])
    component.edit(component.list[1])
    expect(component.editing).toBeNull()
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
})

/** lets the awaited data source calls settle */
function flush(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve))
}
