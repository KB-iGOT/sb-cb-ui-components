import { ChangeDetectionStrategy, Component, Inject } from '@angular/core'
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog'

/** warning: orange icon (leave, close session); primary: blue icon (launch) */
export type LiConfirmDialogType = 'warning' | 'primary'

/** what the dialog closes with: true (confirm), false (cancel), 'extra' (the optional third button) */
export type LiConfirmDialogResult = boolean | 'extra'

export interface LiConfirmDialogData {
  /** the question, e.g. "Close this session for everyone? Learners can no longer respond." */
  description: string
  /** the button that closes with true, e.g. "Close Session" */
  confirmLabel: string
  /** the button that closes with false */
  cancelLabel: string
  /** a Material icon name shown above the text */
  iconName?: string
  /** the icon's colour; primary when not given */
  type?: LiConfirmDialogType
  /** an optional third choice between cancel and confirm, e.g. "End for everyone"; it closes with 'extra' */
  extraLabel?: string
}

/**
 * The play screens' yes / no confirmation, opened with MatDialog. It closes with true from the confirm button,
 * false from Cancel and 'extra' from the optional third button; closing it any other way (Escape, backdrop) gives
 * undefined, which callers treat as no.
 * Same text, buttons and result as consumption's ConfirmationDialogComponent, which this package does not depend on.
 */
@Component({
  selector: 'sb-uic-li-confirm-dialog',
  templateUrl: './li-confirm-dialog.component.html',
  styleUrls: ['./li-confirm-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiConfirmDialogComponent {
  constructor(
    private readonly dialogRef: MatDialogRef<LiConfirmDialogComponent, LiConfirmDialogResult>,
    @Inject(MAT_DIALOG_DATA) readonly data: LiConfirmDialogData,
  ) { }

  get type(): LiConfirmDialogType {
    return this.data.type || 'primary'
  }

  close(result: LiConfirmDialogResult): void {
    this.dialogRef.close(result)
  }
}
