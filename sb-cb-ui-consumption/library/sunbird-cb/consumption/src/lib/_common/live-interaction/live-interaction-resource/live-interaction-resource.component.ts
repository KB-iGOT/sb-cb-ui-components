import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core'
import { MatDialog } from '@angular/material/dialog'
import { Subscription } from 'rxjs'
import {
  LiFormsPickerDialogComponent,
  LiPickerDialogData,
  LiPickerDialogResult,
} from '../li-forms-picker-dialog/li-forms-picker-dialog.component'
import { LI_TITLE_MAX_LENGTH, LI_TITLE_MIN_LENGTH } from '../constants/live-interaction.constants'
import { withCopySuffix } from '../li-form-builder/li-form-builder.component'
import { LiFormSaved, LiFormValue, LiReadResult, LiveInteractionFormSummary } from '../models/live-interaction.model'
import { LiveInteractionService } from '../services/live-interaction.service'

/**
 * The Live Interaction resource editor (spec §3.4): Create New Interaction opens the form builder here;
 * Use Existing opens the Live Interaction picker: its Edit Interaction opens the builder on a copy of a form (Create
 * makes it a new form), and its Use Interaction attaches the form itself, with no copy (action 'used', with the
 * form's own session as sourceSessionId). Either way the host gets the form to attach (formSaved).
 * With editGroupId set it reads that form and opens the builder on it; Update saves it, Cancel drops the edit.
 */
@Component({
  selector: 'sb-uic-live-interaction-resource',
  templateUrl: './live-interaction-resource.component.html',
  styleUrls: ['./live-interaction-resource.component.scss'],
  standalone: false,
})
export class LiveInteractionResourceComponent implements OnChanges, OnDestroy {
  @Input() programId = ''
  @Input() sessionId = ''
  @Input() batchId: string | null = null
  /** how many more resources the session can take */
  @Input() remainingSlots = 1
  /** forms already on the session, so the picker does not offer them again */
  @Input() attachedGroupIds: string[] = []
  @Input() disabled = false
  /** the builder's button that drops a draft: 'Delete' (default) or 'Clear' */
  @Input() discardLabel = 'Delete'
  /** the builder's Resource Title limits */
  @Input() titleMinLength = LI_TITLE_MIN_LENGTH
  @Input() titleMaxLength = LI_TITLE_MAX_LENGTH
  /** the builder's optional Resource Title pattern and its message */
  @Input() titlePattern: RegExp | string | null = null
  @Input() titlePatternError: string | null = null
  /** set to edit that attached form (its question group id); null to add a new one */
  @Input() editGroupId: string | null = null
  /** the session that owns the form being edited, when it was attached from another session (Use Interaction) */
  @Input() editSessionId: string | null = null
  /** the content creator's forms for this session; given, the picker opens on a Content creator content tab */
  @Input() creatorForms: LiveInteractionFormSummary[] | null = null

  /** a form made in the builder; attach it */
  @Output() formSaved = new EventEmitter<LiFormSaved>()
  /** forms to attach as they are (the picker no longer picks; kept for hosts that attach forms themselves) */
  @Output() formsPicked = new EventEmitter<LiveInteractionFormSummary[]>()
  /** the builder was discarded */
  @Output() cancelled = new EventEmitter<void>()

  builderOpen = false
  /** the form being edited, as read; null while it loads, or when it could not be read */
  editForm: LiFormValue | null = null
  /** reading the form to edit */
  loadingForm = false
  /** Edit Interaction in the picker: a copy of that form, which the builder saves as a new one (Create) */
  picked: LiFormValue | null = null
  private dialogSub: Subscription | null = null
  private readSub: Subscription | null = null

  constructor(private dialog: MatDialog, private liveInteractionService: LiveInteractionService) { }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['editGroupId'] || changes['editSessionId']) {
      this.loadForEdit(this.editGroupId)
    }
  }

  ngOnDestroy(): void {
    if (this.dialogSub) {
      this.dialogSub.unsubscribe()
    }
    this.cancelRead()
  }

  get isEditing(): boolean {
    return !!this.editGroupId
  }

  /** the session the edited form belongs to: its source session when attached from another, else this one */
  get formSessionId(): string {
    return (this.isEditing && this.editSessionId) || this.sessionId
  }

  /**
   * The session the form is read for: this session first, else (none set) the session it was attached from. The save
   * still goes to the form's own session (formSessionId).
   */
  get readSessionId(): string | null {
    return this.sessionId || (this.isEditing && this.editSessionId) || null
  }

  get full(): boolean {
    return this.remainingSlots <= 0
  }

  /** what the builder works on: the attached form being edited, else the picked copy, else a new form */
  get builderForm(): LiFormValue | null {
    return this.isEditing ? this.editForm : this.picked
  }

  /** the builder's save button: Create for a picked copy, else the builder's own (Add, or Update when editing) */
  get submitLabel(): string | null {
    return !this.isEditing && this.picked ? 'Create' : null
  }

  createNew(): void {
    if (!this.disabled && !this.full && !this.isEditing) {
      this.picked = null
      this.builderOpen = true
    }
  }

  useExisting(): void {
    if (this.disabled || this.full || this.isEditing) {
      return
    }
    const data: LiPickerDialogData = {
      remainingSlots: this.remainingSlots,
      attachedGroupIds: this.attachedGroupIds,
      target: { programId: this.programId, sessionId: this.sessionId, batchId: this.batchId },
    }
    if (this.creatorForms) {
      data.creatorForms = this.creatorForms
    }
    const ref = this.dialog.open<LiFormsPickerDialogComponent, LiPickerDialogData, LiPickerDialogResult>(
      LiFormsPickerDialogComponent,
      { data, width: '1080px', maxWidth: '95vw', autoFocus: false, panelClass: 'sb-uic-li-picker-panel' },
    )
    if (this.dialogSub) {
      this.dialogSub.unsubscribe()
    }
    this.dialogSub = ref.afterClosed().subscribe(result => {
      if (!result) {
        return
      }
      if (result.action === 'used') {
        // the form goes straight to the session as it is; a draft left open in the builder is dropped
        this.onSaved(result.saved)
        return
      }
      this.picked = result.action === 'edit' ? toCopy(result.read) : null
      this.builderOpen = true
    })
  }

  onSaved(event: LiFormSaved): void {
    this.builderOpen = false
    this.picked = null
    this.formSaved.emit(event)
  }

  onCancelled(): void {
    this.builderOpen = false
    this.picked = null
    this.cancelled.emit()
  }

  /** Reads the form and opens the builder on it; a failed read leaves the builder showing its load error */
  private loadForEdit(groupId: string | null): void {
    this.cancelRead()
    this.editForm = null
    if (!groupId) {
      this.loadingForm = false
      this.builderOpen = false
      return
    }
    this.picked = null
    this.builderOpen = true
    this.loadingForm = true
    this.readSub = this.liveInteractionService.readGroup(this.programId, groupId, this.readSessionId).subscribe({
      next: result => {
        this.loadingForm = false
        this.editForm = toFormValue(result)
      },
      error: () => {
        this.loadingForm = false
        this.editForm = null
      },
    })
  }

  private cancelRead(): void {
    if (this.readSub) {
      this.readSub.unsubscribe()
      this.readSub = null
    }
  }
}

/** the form as read, to edit */
function toFormValue(read: LiReadResult): LiFormValue {
  return {
    title: read.title || '',
    description: read.description || '',
    updatedOn: read.updatedOn,
    locked: !!read.locked,
    questions: read.questions || [],
  }
}

/** Edit Interaction: the questions without their ids, titled "… (Copy)", to save as a new form */
function toCopy(read: LiReadResult): LiFormValue {
  return {
    title: withCopySuffix(read.title || ''),
    description: read.description || '',
    questions: (read.questions || []).map(({ questionId, ...question }) => question),
  }
}
