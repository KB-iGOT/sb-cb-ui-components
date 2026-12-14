import { ResourceListTableComponent } from './resource-list-table.component'

describe('ResourceListTableComponent', () => {
  const row = (addedBy?: string) => ({
    resource: { identifier: `r-${addedBy}`, name: 'R', type: 'html' as const, order: 1, addedBy },
    typeLabel: 'HTML', canEdit: true, editHint: '', canDelete: true,
  })

  it('shows Added by only when a row has it', () => {
    const table = new ResourceListTableComponent()
    table.rows = [row()]
    expect(table.showAddedBy).toBe(false)
    table.rows = [row(), row('Content Creator')]
    expect(table.showAddedBy).toBe(true)
  })

  it('asks to view a Live Interaction when its name is clicked', () => {
    const table = new ResourceListTableComponent()
    const viewed: any[] = []
    table.view.subscribe(resource => viewed.push(resource))
    const resource = { identifier: 'g1', groupId: 'g1', name: 'Warm up', type: 'liveInteraction' as const, order: 1 }
    table.view.emit(resource)
    expect(viewed).toEqual([resource])
  })
})
