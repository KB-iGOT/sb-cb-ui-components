import { Component, EventEmitter, Inject, Input, OnChanges, OnDestroy, Optional, Output, SimpleChanges } from '@angular/core'
import { MatDialog } from '@angular/material/dialog'
import { Subscription } from 'rxjs'
import { ConfirmationDialogComponent } from '../dialog-components/confirmation-dialog/confirmation-dialog.component'
import { LiFormSaved, LiveInteractionFormSummary } from '../live-interaction/models/live-interaction.model'
import {
  SESSION_RESOURCE_DEFAULT_MAX,
  SESSION_RESOURCE_DEFAULT_TYPES,
  SESSION_RESOURCE_TYPES,
  sessionResourceType,
} from './config/session-resource-types'
import { SessionResource, SessionResourceTypeConfig, SessionResourceTypeKey } from './models/session-resource.model'
import { SessionResourceRow } from './resource-list-table/resource-list-table.component'
import {
  SESSION_RESOURCE_CONFIG,
  SESSION_RESOURCE_DATA_SOURCE,
  SessionResourceConfig,
  SessionResourceDataSource,
} from './tokens/session-resource.tokens'

/**
 * The Resources section of a session (spec §3.2): Resource Type, the type's editor, and the table of the
 * session's resources, at most 3. Every add, change and delete is stored straight away through the host's
 * data source, then emitted as resourcesChange.
 */
@Component({
  selector: 'sb-uic-session-resources',
  templateUrl: './session-resources.component.html',
  styleUrls: ['./session-resources.component.scss'],
  standalone: false,
})
export class SessionResourcesComponent implements OnChanges, OnDestroy {
  /** a saved session id (do_…) */
  @Input() sessionId = ''
  /** the Blended Program; Live Interaction forms belong to it */
  @Input() programId = ''
  /** the Program Coordinator's batch; null in the creator flow */
  @Input() batchId: string | null = null
  @Input() resources: SessionResource[] = []
  @Input() maxResources: number | null = null
  /** read-only, e.g. while the course is in review */
  @Input() disabled = false
  /** the portal's rule for resource titles */
  @Input() titlePattern: RegExp | string | null = null
  /** overrides the injected SESSION_RESOURCE_DATA_SOURCE */
  @Input() dataSource: SessionResourceDataSource | null = null

  @Output() resourcesChange = new EventEmitter<SessionResource[]>()
  @Output() error = new EventEmitter<{ step: string, error: any }>()

  list: SessionResource[] = []
  rows: SessionResourceRow[] = []
  types: SessionResourceTypeConfig[]
  selectedTypeKey: SessionResourceTypeKey | null = null
  editing: SessionResource | null = null
  saving = false
  saveError = ''

  private confirmSub: Subscription | null = null

  constructor(
    private dialog: MatDialog,
    @Optional() @Inject(SESSION_RESOURCE_CONFIG) private config: SessionResourceConfig | null,
    @Optional() @Inject(SESSION_RESOURCE_DATA_SOURCE) private injectedDataSource: SessionResourceDataSource | null,
  ) {
    const enabled = (config && config.enabledTypes) || SESSION_RESOURCE_DEFAULT_TYPES
    this.types = SESSION_RESOURCE_TYPES.filter(type => enabled.includes(type.key))
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['resources']) {
      this.setList(this.resources || [])
    }
  }

  ngOnDestroy(): void {
    if (this.confirmSub) {
      this.confirmSub.unsubscribe()
    }
  }

  get source(): SessionResourceDataSource | null {
    return this.dataSource || this.injectedDataSource
  }

  get max(): number {
    return this.maxResources || (this.config && this.config.maxResources) || SESSION_RESOURCE_DEFAULT_MAX
  }

  get remainingSlots(): number {
    return Math.max(0, this.max - this.list.length)
  }

  /** no room for another resource; editing one is still allowed */
  get full(): boolean {
    return this.remainingSlots === 0 && !this.editing
  }

  get selectedType(): SessionResourceTypeConfig | undefined {
    return this.selectedTypeKey ? sessionResourceType(this.selectedTypeKey) : undefined
  }

  get attachedGroupIds(): string[] {
    return this.list.filter(resource => resource.groupId).map(resource => resource.groupId as string)
  }

  get busy(): boolean {
    return this.disabled || this.saving
  }

  onType(key: SessionResourceTypeKey): void {
    this.selectedTypeKey = key
    this.editing = null
    this.saveError = ''
  }

  /** a file resource was created or changed */
  onFileSaved(resource: SessionResource): void {
    const editing = this.editing
    const next = editing
      ? this.list.map(item => item.identifier === editing.identifier ? { ...resource, order: item.order } : item)
      : [...this.list, resource]
    this.persist(next, editing ? 'updateFile' : 'addFile')
  }

  /** a form was made in the builder */
  onFormSaved(event: LiFormSaved): void {
    const existing = this.list.find(item => item.groupId === event.groupId)
    if (existing) {
      this.persist(this.list.map(item => item === existing ? { ...item, name: event.title } : item), 'updateLiveInteraction')
      return
    }
    if (!this.remainingSlots) {
      return
    }
    this.persist([...this.list, this.liveInteractionResource(event.groupId, event.title)], 'addLiveInteraction')
  }

  /** forms were picked in Use Existing */
  onFormsPicked(forms: LiveInteractionFormSummary[]): void {
    const attached = new Set(this.attachedGroupIds)
    const added = forms
      .filter(form => !attached.has(form.groupId))
      .slice(0, this.remainingSlots)
      .map(form => this.liveInteractionResource(form.groupId, form.title))
    if (added.length) {
      this.persist([...this.list, ...added], 'attachLiveInteraction')
    }
  }

  onEditorCancelled(): void {
    this.editing = null
  }

  edit(resource: SessionResource): void {
    if (this.busy || !this.canEdit(resource)) {
      return
    }
    this.editing = resource
    this.selectedTypeKey = resource.type
    this.saveError = ''
  }

  remove(resource: SessionResource): void {
    if (this.busy) {
      return
    }
    const ref = this.dialog.open(ConfirmationDialogComponent, {
      width: '420px',
      autoFocus: false,
      data: {
        iconName: 'delete',
        type: 'warning',
        description: `Delete "${resource.name}" from this session?`,
        buttonsPositionClass: 'justify-center',
        buttons: [
          { text: 'Cancel', response: false, classes: 'btn-out-line' },
          { text: 'Delete', response: true, classes: 'succes-button' },
        ],
      },
    })
    if (this.confirmSub) {
      this.confirmSub.unsubscribe()
    }
    this.confirmSub = ref.afterClosed().subscribe(confirmed => {
      if (confirmed === true) {
        if (this.editing && this.editing.identifier === resource.identifier) {
          this.editing = null
        }
        this.persist(this.list.filter(item => item.identifier !== resource.identifier), 'removeResource')
      }
    })
  }

  canEdit(resource: SessionResource): boolean {
    // a Live Interaction form is edited from its own data, and the API to read it is not available yet (spec Q2)
    return !resource.readonly && resource.type !== 'liveInteraction' && !!sessionResourceType(resource.type)
  }

  trackByKey(_index: number, type: SessionResourceTypeConfig): string {
    return type.key
  }

  private async persist(next: SessionResource[], step: string): Promise<void> {
    const source = this.source
    if (!source) {
      this.saveError = 'Resources can\'t be saved here.'
      this.error.emit({ step, error: new Error('No SessionResourceDataSource provided') })
      return
    }
    const numbered = next.map((resource, index) => ({ ...resource, order: index + 1 }))
    this.saving = true
    this.saveError = ''
    try {
      await source.saveResources(this.sessionId, numbered)
      this.saving = false
      this.editing = null
      this.setList(numbered)
      this.resourcesChange.emit(numbered)
    } catch (error) {
      this.saving = false
      this.saveError = 'Couldn\'t save the session\'s resources. Please try again.'
      this.error.emit({ step, error })
    }
  }

  private setList(resources: SessionResource[]): void {
    this.list = [...resources].sort((a, b) => (a.order || 0) - (b.order || 0))
    this.rows = this.list.map(resource => {
      const type = sessionResourceType(resource.type)
      const canEdit = this.canEdit(resource)
      return {
        resource,
        typeLabel: type ? type.label : resource.type,
        canEdit: canEdit && !this.disabled,
        editHint: resource.readonly ? 'Saved before resources; it can be deleted but not edited'
          : resource.type === 'liveInteraction' ? 'Live Interaction forms can\'t be edited here yet' : '',
        canDelete: !this.disabled,
      }
    })
  }

  private liveInteractionResource(groupId: string, title: string): SessionResource {
    return { identifier: groupId, groupId, name: title, type: 'liveInteraction', order: this.list.length + 1 }
  }
}
