import { Component, Inject, OnDestroy } from '@angular/core'
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog'
import { Subscription } from 'rxjs'
import {
  LI_ERROR_RESOURCE_LIMIT,
  LI_TITLE_MAX_LENGTH,
  LI_TITLE_MIN_LENGTH,
  LI_TITLE_PATTERN_ERROR,
} from '../constants/live-interaction.constants'
import { LiCopyRequest, LiFormSaved } from '../models/live-interaction.model'
import { LiveInteractionApiError, LiveInteractionService } from '../services/live-interaction.service'

export interface LiCopyTitleDialogData {
  /** the form to copy, and the session to copy it into; the title is the user's */
  copy: Omit<LiCopyRequest, 'title'>
  /** prefilled: the source form's title */
  title: string
  titleMinLength?: number
  titleMaxLength?: number
  titlePattern?: RegExp | string | null
  titlePatternError?: string | null
}

/**
 * "Title Change" for Use Interaction: the user names the copy, and Create copies the form into the session
 * (POST /rts/v1/question-group/copy). Closes with the new form, as the builder reports one it made; a failure is
 * shown here and the dialog stays open.
 */
@Component({
  selector: 'sb-uic-li-copy-title-dialog',
  templateUrl: './li-copy-title-dialog.component.html',
  styleUrls: ['./li-copy-title-dialog.component.scss'],
  standalone: false,
})
export class LiCopyTitleDialogComponent implements OnDestroy {
  title: string
  touched = false
  saving = false
  error = ''
  readonly titleMinLength: number
  readonly titleMaxLength: number
  private copySub: Subscription | null = null

  constructor(
    private dialogRef: MatDialogRef<LiCopyTitleDialogComponent, LiFormSaved | undefined>,
    @Inject(MAT_DIALOG_DATA) public data: LiCopyTitleDialogData,
    private liveInteractionService: LiveInteractionService,
  ) {
    this.titleMinLength = data.titleMinLength || LI_TITLE_MIN_LENGTH
    this.titleMaxLength = data.titleMaxLength || LI_TITLE_MAX_LENGTH
    this.title = (data.title || '').slice(0, this.titleMaxLength)
    // a source title that breaks the rules says so at once, as Create stays disabled
    this.touched = !!this.title && !this.titleValid
  }

  ngOnDestroy(): void {
    if (this.copySub) {
      this.copySub.unsubscribe()
    }
  }

  get titleValid(): boolean {
    const title = this.title.trim()
    return title.length > 0 && title.length >= this.titleMinLength && title.length <= this.titleMaxLength
      && this.titleMatchesPattern
  }

  get titleError(): string {
    const title = this.title.trim()
    if (title.length > 0 && title.length < this.titleMinLength) {
      return `Use at least ${this.titleMinLength} characters`
    }
    if (title.length > this.titleMaxLength) {
      return `Use at most ${this.titleMaxLength} characters`
    }
    if (title.length > 0 && !this.titleMatchesPattern) {
      return this.data.titlePatternError || LI_TITLE_PATTERN_ERROR
    }
    return 'Enter a resource title'
  }

  private get titleMatchesPattern(): boolean {
    return !this.data.titlePattern || new RegExp(this.data.titlePattern).test(this.title.trim())
  }

  create(): void {
    this.touched = true
    if (this.saving || !this.titleValid) {
      return
    }
    const title = this.title.trim()
    const copy = this.data.copy
    this.saving = true
    this.error = ''
    this.copySub = this.liveInteractionService.copyGroup({ ...copy, title }).subscribe({
      next: result => {
        this.saving = false
        this.dialogRef.close({
          title,
          action: 'created',
          groupId: result.groupId,
          programId: result.programId || copy.target.programId,
          sessionId: result.sessionId || copy.target.sessionId,
          batchId: result.batchId === undefined ? copy.target.batchId || null : result.batchId,
          questionCount: result.questionCount,
          updatedOn: result.updatedOn,
        })
      },
      error: error => {
        this.saving = false
        this.error = copyErrorMessage(error)
      },
    })
  }

  cancel(): void {
    if (!this.saving) {
      this.dialogRef.close(undefined)
    }
  }
}

function copyErrorMessage(error: any): string {
  if (error instanceof LiveInteractionApiError) {
    if (error.code === LI_ERROR_RESOURCE_LIMIT) {
      return 'This session can\'t take more resources.'
    }
    if (error.isGroupGone) {
      return 'This interaction no longer exists.'
    }
    if (error.status === 403) {
      return 'You can\'t add this interaction here.'
    }
  }
  return 'Couldn\'t add this interaction. Please try again.'
}
