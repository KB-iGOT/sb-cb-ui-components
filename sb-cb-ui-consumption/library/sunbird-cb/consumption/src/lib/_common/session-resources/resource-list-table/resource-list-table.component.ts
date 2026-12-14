import { Component, EventEmitter, Input, Output } from '@angular/core'
import { SessionResource } from '../models/session-resource.model'

/** One table row, worked out by the container */
export interface SessionResourceRow {
  resource: SessionResource
  typeLabel: string
  canEdit: boolean
  /** false leaves the ✎ out, e.g. a Live Interaction used from another session; absent means shown */
  showEdit?: boolean
  /** why edit is off, for its tooltip */
  editHint: string
  canDelete: boolean
  /** why delete is off, for its tooltip */
  deleteHint?: string
}

/**
 * Sr. No. | Full name | Type | Added by | Actions (edit, delete), with an empty state. Added by is shown only
 * when a row has it, so the creator's table stays as it was.
 */
@Component({
  selector: 'sb-uic-resource-list-table',
  templateUrl: './resource-list-table.component.html',
  styleUrls: ['./resource-list-table.component.scss'],
  standalone: false,
})
export class ResourceListTableComponent {
  @Input() rows: SessionResourceRow[] = []
  /** the row being edited, highlighted */
  @Input() activeIdentifier: string | null = null
  /** a Live Interaction name was clicked: show its questions */
  @Output() view = new EventEmitter<SessionResource>()
  @Output() edit = new EventEmitter<SessionResource>()
  @Output() remove = new EventEmitter<SessionResource>()

  get showAddedBy(): boolean {
    return (this.rows || []).some(row => !!row.resource.addedBy)
  }

  trackById(_index: number, row: SessionResourceRow): string {
    return row.resource.identifier
  }
}
