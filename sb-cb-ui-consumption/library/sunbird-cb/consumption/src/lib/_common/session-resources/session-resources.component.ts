import { Component, EventEmitter, HostBinding, Inject, Input, OnChanges, OnDestroy, Optional, Output, SimpleChanges } from '@angular/core'
import { MatDialog } from '@angular/material/dialog'
import { Subscription } from 'rxjs'
import { ConfirmationDialogComponent } from '../dialog-components/confirmation-dialog/confirmation-dialog.component'
import { LiFormViewDialogComponent, LiFormViewDialogData } from '../live-interaction/li-form-view-dialog/li-form-view-dialog.component'
import { LiFormSaved, LiveInteractionFormSummary } from '../live-interaction/models/live-interaction.model'
import {
  SESSION_RESOURCE_DEFAULT_MAX,
  SESSION_RESOURCE_DEFAULT_TYPES,
  SESSION_RESOURCE_TITLE_MAX_LENGTH,
  SESSION_RESOURCE_TITLE_MIN_LENGTH,
  enabledSessionResourceTypes,
  sessionResourceType,
} from './config/session-resource-types'
import {
  LinkResourceInput,
  SessionResource,
  SessionResourceTypeConfig,
  SessionResourceTypeKey,
} from './models/session-resource.model'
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
 *
 * The Program Coordinator's batch (PC spec §7.1) also shows the content creator's resources as lockedResources
 * (never edited, deleted, stored or counted against the cap), can hide the editor alone (canAdd), lists Live
 * Interaction first, and sets the discard label and title lengths.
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
  /** shown when a title does not match titlePattern */
  @Input() titlePatternError: string | null = null
  /**
   * the Live Interaction builder's title rule, kept apart from titlePattern so a host's file title rule does not
   * reach Live Interaction titles (the creator's do not take one); the Program Coordinator passes its own
   */
  @Input() liveInteractionTitlePattern: RegExp | string | null = null
  @Input() liveInteractionTitlePatternError: string | null = null
  @Input() titleMinLength = SESSION_RESOURCE_TITLE_MIN_LENGTH
  @Input() titleMaxLength = SESSION_RESOURCE_TITLE_MAX_LENGTH
  /** overrides the injected SESSION_RESOURCE_DATA_SOURCE */
  @Input() dataSource: SessionResourceDataSource | null = null
  /**
   * Shown before the session's own resources and never edited, deleted, stored or counted against the cap,
   * e.g. the content creator's resources on a batch session. Their forms cannot be attached again.
   */
  @Input() lockedResources: SessionResource[] = []
  /** false hides the editor only; the table and its actions stay */
  @Input() canAdd = true
  /** Live Interaction rows first, then the rest; locked rows first within each */
  @Input() liveInteractionFirst = false
  /** the editors' button that drops a draft: 'Delete' (default) or 'Clear' */
  @Input() discardLabel = 'Delete'
  /**
   * narrows the Resource Type dropdown to these of the config's types, e.g. a session whose template does not
   * allow content uploads; null offers them all. Resources of a type left out can still be edited.
   */
  @Input() enabledTypes: SessionResourceTypeKey[] | null = null
  /**
   * true gives the Live Interaction picker a Content creator content tab: the locked Live Interaction rows, which
   * can only be edited as a copy. The host decides who sees it, e.g. the Program Coordinator.
   */
  @Input() showCreatorLiveInteractions = false

  @Output() resourcesChange = new EventEmitter<SessionResource[]>()
  @Output() error = new EventEmitter<{ step: string, error: any }>()

  list: SessionResource[] = []
  /** the picker's Content creator content tab; null without showCreatorLiveInteractions */
  creatorForms: LiveInteractionFormSummary[] | null = null
  rows: SessionResourceRow[] = []
  types: SessionResourceTypeConfig[]
  /** every type the config enables; enabledTypes picks from these */
  private readonly configTypes: SessionResourceTypeConfig[]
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
    this.configTypes = enabledSessionResourceTypes(enabled, config && config.labels)
    this.types = this.configTypes
  }

  /** the host's control height (SessionResourceConfig.controlHeight), read by _li-controls.scss; inherited by the editors */
  @HostBinding('style.--li-control-height')
  get controlHeight(): string | null {
    const height = this.config && this.config.controlHeight
    return height && height > 0 ? `${height}px` : null
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['enabledTypes']) {
      this.setTypes()
    }
    if (changes['resources']) {
      this.setList(this.resources || [])
    } else if (changes['lockedResources'] || changes['liveInteractionFirst'] || changes['disabled']) {
      this.buildRows()
    }
    if (changes['lockedResources'] || changes['showCreatorLiveInteractions'] || changes['programId']
      || changes['sessionId']) {
      this.creatorForms = this.buildCreatorForms()
    }
  }

  ngOnDestroy(): void {
    if (this.confirmSub) {
      this.confirmSub.unsubscribe()
    }
  }

  private setTypes(): void {
    const allowed = this.enabledTypes
    this.types = allowed ? this.configTypes.filter(type => allowed.includes(type.key)) : this.configTypes
    // a new resource of a type no longer offered is dropped; editing an existing one carries on
    if (this.selectedTypeKey && !this.editing && !this.types.some(type => type.key === this.selectedTypeKey)) {
      this.selectedTypeKey = null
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
    return this.selectedTypeKey ? this.typeConfig(this.selectedTypeKey) : undefined
  }

  get attachedGroupIds(): string[] {
    return [...this.locked, ...this.list].filter(resource => resource.groupId).map(resource => resource.groupId as string)
  }

  /** the editor box: hidden when read-only or when the host lets nothing be added */
  get showEditor(): boolean {
    return !this.disabled && this.canAdd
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

  /** a url resource was added or changed in the link editor */
  onLinkSaved(input: LinkResourceInput): void {
    const editing = this.editing
    if (editing) {
      this.persist(this.list.map(item => item.identifier === editing.identifier
        ? { ...item, name: input.title, artifactUrl: input.url } : item), 'updateLink')
      return
    }
    if (!this.remainingSlots) {
      return
    }
    const resource: SessionResource = {
      identifier: `url-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
      name: input.title,
      type: 'url',
      artifactUrl: input.url,
      order: this.list.length + 1,
    }
    this.persist([...this.list, resource], 'addLink')
  }

  /** a form was made or updated in the builder */
  onFormSaved(event: LiFormSaved): void {
    const editing = this.editing
    // the form itself is saved; the edit is over even if saving the list fails (the row's ✎ starts it again)
    this.editing = null
    if (editing && editing.type === 'liveInteraction' && event.action === 'created') {
      // a locked form being edited was saved as a copy (Use as Template): the copy takes its place
      const copy = this.liveInteractionResource(event.groupId, event.title)
      this.persist(this.list.map(item => item === editing ? { ...copy, order: item.order } : item), 'replaceLiveInteraction')
      return
    }
    const existing = this.list.find(item => (item.groupId || item.identifier) === event.groupId && item.type === 'liveInteraction')
    if (existing) {
      this.persist(this.list.map(item => item === existing ? { ...item, name: event.title } : item), 'updateLiveInteraction')
      return
    }
    if (!this.remainingSlots) {
      return
    }
    // Use Interaction attaches a form as it is: the row keeps the session that owns it
    const resource = event.action === 'used'
      ? this.attachedLiveInteraction(event.groupId, event.title, event.sourceSessionId, event.sourceProgramId)
      : this.liveInteractionResource(event.groupId, event.title)
    this.persist([...this.list, resource], 'addLiveInteraction')
  }

  /** forms were picked in Use Existing */
  onFormsPicked(forms: LiveInteractionFormSummary[]): void {
    const attached = new Set(this.attachedGroupIds)
    const added = forms
      .filter(form => !attached.has(form.groupId))
      .slice(0, this.remainingSlots)
      // attached as they are: a form from another session keeps the session that owns it
      .map(form => this.attachedLiveInteraction(form.groupId, form.title, form.sessionId, form.programId))
    if (added.length) {
      this.persist([...this.list, ...added], 'attachLiveInteraction')
    }
  }

  onEditorCancelled(): void {
    this.editing = null
  }

  /**
   * A Live Interaction name was clicked: its questions, read-only. Not blocked while saving: it changes nothing.
   * In the Program Coordinator's batch flow (showCreatorLiveInteractions) without a batch (a batch being created),
   * a used form is read where it came from (its sourceProgramId and sourceSessionId): no batch links it to this
   * program yet, so reading it for this program is "not found". Everywhere else (the creator's session editor, a
   * batch that exists) it is read for this program and session first; only when one is not set, where it came from.
   */
  view(resource: SessionResource): void {
    if (!resource || resource.type !== 'liveInteraction') {
      return
    }
    const fromSource = this.showCreatorLiveInteractions && !this.batchId && !!resource.sourceProgramId
    const data: LiFormViewDialogData = fromSource
      ? {
        programId: resource.sourceProgramId as string,
        groupId: resource.groupId || resource.identifier,
        sessionId: resource.sourceSessionId || this.sessionId || null,
        title: resource.name,
      }
      : {
        programId: this.programId || resource.sourceProgramId,
        groupId: resource.groupId || resource.identifier,
        sessionId: this.sessionId || resource.sourceSessionId || null,
        title: resource.name,
      }
    this.dialog.open(LiFormViewDialogComponent, {
      width: '720px',
      maxWidth: '95vw',
      autoFocus: false,
      data,
    })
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
    if (this.busy || this.isLocked(resource)) {
      return
    }
    const prompt = this.removePrompt(resource)
    const ref = this.dialog.open(ConfirmationDialogComponent, {
      width: '420px',
      autoFocus: false,
      data: {
        iconName: 'delete',
        type: 'warning',
        description: prompt.description,
        buttonsPositionClass: 'justify-center',
        buttons: [
          { text: 'Cancel', response: false, classes: 'btn-out-line' },
          { text: prompt.confirm, response: true, classes: 'succes-button' },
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
        this.deleteResource(resource)
      }
    })
  }

  /**
   * The delete prompt. A Live Interaction the host deletes for good with its row (a form made in this session) says so;
   * one attached from another session (Use Interaction) is only taken off this session, and the form stays.
   */
  private removePrompt(resource: SessionResource): { description: string, confirm: string } {
    if (resource.type !== 'liveInteraction') {
      return { description: `Delete "${resource.name}" from this session?`, confirm: 'Delete' }
    }
    const source = this.source
    if (source && source.deletesPermanently && source.deletesPermanently(this.sessionId, resource)) {
      return {
        description: `This live interaction "${resource.name}" will be deleted permanently. This can't be undone.`,
        confirm: 'Delete',
      }
    }
    return {
      description: `This live interaction "${resource.name}" will be removed from this session. The live interaction itself will not be deleted.`,
      confirm: 'Remove',
    }
  }

  /** What goes with the resource first (the host's removeResource, e.g. its Live Interaction form), then the list */
  private async deleteResource(resource: SessionResource): Promise<void> {
    const source = this.source
    if (source && source.removeResource) {
      this.saving = true
      this.saveError = ''
      try {
        await source.removeResource(this.sessionId, resource)
      } catch (error) {
        this.saving = false
        this.saveError = `Couldn't delete "${resource.name}". Please try again.`
        this.error.emit({ step: 'removeResource', error })
        return
      }
    }
    await this.persist(this.list.filter(item => item.identifier !== resource.identifier), 'removeResource')
  }

  canEdit(resource: SessionResource): boolean {
    return !resource.readonly && !this.isLocked(resource) && !this.isAttached(resource) && !!sessionResourceType(resource.type)
  }

  /** a Live Interaction used as it is from another session (Use Existing): it is not edited here, so it has no ✎ */
  private isAttached(resource: SessionResource): boolean {
    return resource.type === 'liveInteraction' && !!resource.sourceSessionId
  }

  /** the Live Interaction form being edited (its question group id), for the Live Interaction editor */
  get editingGroupId(): string | null {
    const editing = this.editing
    return editing && editing.type === 'liveInteraction' ? editing.groupId || editing.identifier : null
  }

  /** the session that owns that form, when it was attached as it is from another session (Use Interaction) */
  get editingSessionId(): string | null {
    const editing = this.editing
    return editing && editing.type === 'liveInteraction' ? editing.sourceSessionId || null : null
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

  private get locked(): SessionResource[] {
    return this.lockedResources || []
  }

  /**
   * The locked Live Interaction rows as picker forms. The creator saved them under the template session, which a
   * batch session shares its sessionId with, unless the row names the session it came from.
   */
  private buildCreatorForms(): LiveInteractionFormSummary[] | null {
    if (!this.showCreatorLiveInteractions) {
      return null
    }
    return this.locked
      .filter(resource => resource.type === 'liveInteraction' && resource.groupId)
      .map(resource => ({
        groupId: resource.groupId as string,
        programId: resource.sourceProgramId || this.programId,
        sessionId: resource.sourceSessionId || this.sessionId,
        title: resource.name,
        createdBy: '',
        createdByName: resource.addedBy || 'Content Creator',
        createdOn: '',
        questionCount: 0,
        responseCount: 0,
        locked: false,
      }))
  }

  private isLocked(resource: SessionResource): boolean {
    return this.locked.includes(resource)
  }

  /** the host's label for the type when it gives one, else the library's */
  private typeConfig(key: SessionResourceTypeKey): SessionResourceTypeConfig | undefined {
    return this.types.find(type => type.key === key) || sessionResourceType(key)
  }

  private setList(resources: SessionResource[]): void {
    this.list = [...resources].sort((a, b) => (a.order || 0) - (b.order || 0))
    this.buildRows()
  }

  private buildRows(): void {
    const lockedRows = this.locked.map(resource => this.row(resource, true))
    const ownRows = this.list.map(resource => this.row(resource, false))
    if (!this.liveInteractionFirst) {
      this.rows = [...lockedRows, ...ownRows]
      return
    }
    const isLi = (row: SessionResourceRow) => row.resource.type === 'liveInteraction'
    this.rows = [
      ...lockedRows.filter(isLi), ...ownRows.filter(isLi),
      ...lockedRows.filter(row => !isLi(row)), ...ownRows.filter(row => !isLi(row)),
    ]
  }

  private row(resource: SessionResource, locked: boolean): SessionResourceRow {
    const type = this.typeConfig(resource.type)
    const lockedHint = 'Added by the content creator; it can\'t be changed'
    return {
      resource,
      typeLabel: type ? type.label : resource.type,
      canEdit: !locked && this.canEdit(resource) && !this.disabled,
      // A row that can never be edited (creator's, attached, saved before resources) shows no ✎ at all.
      showEdit: !locked && this.canEdit(resource),
      editHint: '',
      canDelete: !locked && !this.disabled,
      deleteHint: locked ? lockedHint : '',
    }
  }

  private liveInteractionResource(groupId: string, title: string): SessionResource {
    return { identifier: groupId, groupId, name: title, type: 'liveInteraction', order: this.list.length + 1 }
  }

  /**
   * A form attached as it is (Use Interaction / Use Existing) always keeps a sourceSessionId, and the sourceProgramId
   * when known (the session and program that own it), so its row has no ✎. Batch sessions can share the session id of the form they
   * use (or the form may not say), so the owner falls back to this session; a form of this session falls back to this
   * program too. A form from another session keeps only the program it came with: this program may not own it.
   * Delete is unchanged: a host deletes a form for good only when it has no sourceSessionId or it equals the session,
   * exactly as when the field was left out.
   */
  private attachedLiveInteraction(groupId: string, title: string, sourceSessionId?: string | null,
                                  sourceProgramId?: string | null): SessionResource {
    const resource: SessionResource = {
      ...this.liveInteractionResource(groupId, title),
      sourceSessionId: sourceSessionId || this.sessionId,
    }
    const ownSession = !sourceSessionId || sourceSessionId === this.sessionId
    const programId = sourceProgramId || (ownSession ? this.programId : null)
    if (programId) {
      resource.sourceProgramId = programId
    }
    return resource
  }
}
