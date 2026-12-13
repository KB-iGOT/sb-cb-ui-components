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
})
