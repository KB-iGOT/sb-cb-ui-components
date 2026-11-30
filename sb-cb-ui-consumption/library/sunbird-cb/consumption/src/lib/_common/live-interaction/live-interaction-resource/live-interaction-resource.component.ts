import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core'
import { MatDialog } from '@angular/material/dialog'
import { Subscription } from 'rxjs'
import {
  LiFormsPickerDialogComponent,
  LiPickerDialogData,
  LiPickerDialogResult,
} from '../li-forms-picker-dialog/li-forms-picker-dialog.component'
import { LI_TITLE_MAX_LENGTH, LI_TITLE_MIN_LENGTH } from '../constants/live-interaction.constants'
import { LiFormSaved, LiveInteractionFormSummary } from '../models/live-interaction.model'

/**
 * The Live Interaction resource editor (spec §3.4): Create New Interaction opens the form builder here;
 * Use Existing opens the Audience Connect Forms picker. Either way the host gets the form(s) to attach.
 */
@Component({
  selector: 'sb-uic-live-interaction-resource',
  templateUrl: './live-interaction-resource.component.html',
  styleUrls: ['./live-interaction-resource.component.scss'],
  standalone: false,
})
export class LiveInteractionResourceComponent implements OnDestroy {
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

  /** a form made in the builder; attach it */
  @Output() formSaved = new EventEmitter<LiFormSaved>()
  /** forms picked in Use Existing; attach them */
  @Output() formsPicked = new EventEmitter<LiveInteractionFormSummary[]>()
  /** the builder was discarded */
  @Output() cancelled = new EventEmitter<void>()

  builderOpen = false
  private dialogSub: Subscription | null = null

  constructor(private dialog: MatDialog) { }

  ngOnDestroy(): void {
    if (this.dialogSub) {
      this.dialogSub.unsubscribe()
    }
  }

  get full(): boolean {
    return this.remainingSlots <= 0
  }

  createNew(): void {
    if (!this.disabled && !this.full) {
      this.builderOpen = true
    }
  }

  useExisting(): void {
    if (this.disabled || this.full) {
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
}
