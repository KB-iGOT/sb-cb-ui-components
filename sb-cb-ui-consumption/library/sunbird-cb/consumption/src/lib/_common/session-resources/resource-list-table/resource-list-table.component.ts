import { Component, EventEmitter, Input, Output } from '@angular/core'
import { SessionResource } from '../models/session-resource.model'

/** One table row, worked out by the container */
export interface SessionResourceRow {
  resource: SessionResource
  typeLabel: string
  canEdit: boolean
  /** why edit is off, for its tooltip */
  editHint: string
  canDelete: boolean
}

/** Sr. No. | Full name | Type | Actions (edit, delete), with an empty state */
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
  @Output() edit = new EventEmitter<SessionResource>()
  @Output() remove = new EventEmitter<SessionResource>()

  trackById(_index: number, row: SessionResourceRow): string {
    return row.resource.identifier
  }
}
