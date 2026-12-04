import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core'
import { MatDialog } from '@angular/material/dialog'
import { Subscription } from 'rxjs'
import {
  LiFormsPickerDialogComponent,
  LiPickerDialogData,
  LiPickerDialogResult,
} from '../li-forms-picker-dialog/li-forms-picker-dialog.component'
import { LI_TITLE_MAX_LENGTH, LI_TITLE_MIN_LENGTH } from '../constants/live-interaction.constants'
import { LiFormSaved, LiFormValue, LiveInteractionFormSummary } from '../models/live-interaction.model'
import { LiveInteractionService } from '../services/live-interaction.service'

/**
 * The Live Interaction resource editor (spec §3.4): Create New Interaction opens the form builder here;
 * Use Existing opens the Audience Connect Forms picker. Either way the host gets the form(s) to attach.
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

  /** a form made in the builder; attach it */
  @Output() formSaved = new EventEmitter<LiFormSaved>()
  /** forms picked in Use Existing; attach them */
  @Output() formsPicked = new EventEmitter<LiveInteractionFormSummary[]>()
  /** the builder was discarded */
  @Output() cancelled = new EventEmitter<void>()

  builderOpen = false
  /** the form being edited, as read; null while it loads, or when it could not be read */
  editForm: LiFormValue | null = null
  /** reading the form to edit */
  loadingForm = false
  private dialogSub: Subscription | null = null
  private readSub: Subscription | null = null

  constructor(private dialog: MatDialog, private liveInteractionService: LiveInteractionService) { }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['editGroupId']) {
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

  get full(): boolean {
    return this.remainingSlots <= 0
  }

  createNew(): void {
    if (!this.disabled && !this.full && !this.isEditing) {
      this.builderOpen = true
    }
  }

  useExisting(): void {
    if (this.disabled || this.full || this.isEditing) {
      return
    }
    const data: LiPickerDialogData = { remainingSlots: this.remainingSlots, attachedGroupIds: this.attachedGroupIds }
    const ref = this.dialog.open<LiFormsPickerDialogComponent, LiPickerDialogData, LiPickerDialogResult>(
      LiFormsPickerDialogComponent,
      { data, width: '880px', maxWidth: '95vw', autoFocus: false, panelClass: 'sb-uic-li-picker-panel' },
    )
    if (this.dialogSub) {
      this.dialogSub.unsubscribe()
    }
    this.dialogSub = ref.afterClosed().subscribe(result => {
      if (!result) {
        return
      }
      if (result.action === 'createNew') {
        this.builderOpen = true
      } else if (result.action === 'done' && result.forms.length) {
        this.formsPicked.emit(result.forms)
      }
    })
  }

  onSaved(event: LiFormSaved): void {
    this.builderOpen = false
    this.formSaved.emit(event)
  }

  onCancelled(): void {
    this.builderOpen = false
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
    this.builderOpen = true
    this.loadingForm = true
    this.readSub = this.liveInteractionService.readGroup(this.programId, groupId, this.sessionId || null).subscribe({
      next: result => {
        this.loadingForm = false
        this.editForm = {
          title: result.title || '',
          description: result.description || '',
          updatedOn: result.updatedOn,
          locked: !!result.locked,
          questions: result.questions,
        }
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
