import { Component, Inject, OnDestroy, OnInit } from '@angular/core'
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog'
import { Subscription } from 'rxjs'
import { LiReadResult } from '../models/live-interaction.model'
import { LiImageZoomService } from '../../live-interaction-play/services/li-image-zoom.service'
import { LiveInteractionService } from '../services/live-interaction.service'

export interface LiFormViewDialogData {
  programId: string
  groupId: string
  /** the session the form belongs to; read with it when given */
  sessionId?: string | null
  /** shown while the form loads, and if the read gives none */
  title?: string
}

/** A Live Interaction form, read-only: its title and every question with its options. Opened from a resource row. */
@Component({
  selector: 'sb-uic-li-form-view-dialog',
  templateUrl: './li-form-view-dialog.component.html',
  styleUrls: ['./li-form-view-dialog.component.scss'],
  standalone: false,
})
export class LiFormViewDialogComponent implements OnInit, OnDestroy {
  loading = false
  error = ''
  form: LiReadResult | null = null

  private readSub: Subscription | null = null

  constructor(
    private dialogRef: MatDialogRef<LiFormViewDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: LiFormViewDialogData,
    private liveInteractionService: LiveInteractionService,
    private imageZoom: LiImageZoomService,
  ) { }

  get title(): string {
    return (this.form && this.form.title) || (this.data && this.data.title) || 'Live Interaction'
  }

  ngOnInit(): void {
    this.read()
  }

  ngOnDestroy(): void {
    this.unsubscribe()
    this.imageZoom.hideHover()
    this.imageZoom.close()
  }

  read(): void {
    this.unsubscribe()
    this.loading = true
    this.error = ''
    const data = this.data || {} as LiFormViewDialogData
    this.readSub = this.liveInteractionService.readGroup(data.programId, data.groupId, data.sessionId || null).subscribe({
      next: result => {
        this.loading = false
        this.form = result
      },
      error: () => {
        this.loading = false
        this.error = 'Couldn\'t load this form\'s questions.'
      },
    })
  }

  close(): void {
    this.dialogRef.close()
  }

  private unsubscribe(): void {
    if (this.readSub) {
      this.readSub.unsubscribe()
      this.readSub = null
    }
  }
}
