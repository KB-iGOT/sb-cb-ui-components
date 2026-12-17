import { ChangeDetectionStrategy, Component, Inject } from '@angular/core'
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog'
import { Observable } from 'rxjs'
import { map, take } from 'rxjs/operators'
import { LI_PLAY_DEFAULT_LABELS, LiPlayLabels } from '../../tokens/li-play.tokens'

export type LiLeaveDialogLabels = Pick<LiPlayLabels,
  'leaveDialogTitle' | 'leaveDialogBody' | 'leaveDialogLeave' | 'leaveDialogStay' | 'leaveDialogClose'>

export interface LiLeaveDialogData {
  labels?: LiLeaveDialogLabels
}

/**
 * The learner's "Leave the live session?" (learner spec §3.5): opened from the stage's Leave session, the PiP's ×, and
 * by the host for back / logout while joined. Closes with true for Leave session; Stay in session, × and Escape close
 * with false.
 */
@Component({
  selector: 'sb-uic-li-leave-dialog',
  templateUrl: './li-leave-dialog.component.html',
  styleUrls: ['./li-leave-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiLeaveDialogComponent {
  readonly labels: LiLeaveDialogLabels

  constructor(
    private readonly dialogRef: MatDialogRef<LiLeaveDialogComponent, boolean>,
    @Inject(MAT_DIALOG_DATA) data: LiLeaveDialogData | null,
  ) {
    this.labels = (data && data.labels) || LI_PLAY_DEFAULT_LABELS
  }

  close(leave: boolean): void {
    this.dialogRef.close(leave)
  }
}

/** Opens the leave dialog; emits once: true to leave, false to stay (however it was closed) */
export function liAskToLeave(dialog: MatDialog, labels?: LiLeaveDialogLabels): Observable<boolean> {
  const ref = dialog.open<LiLeaveDialogComponent, LiLeaveDialogData, boolean>(LiLeaveDialogComponent, {
    width: '440px',
    maxWidth: 'calc(100vw - 32px)',
    autoFocus: false,
    data: { labels },
  })
  return ref.afterClosed().pipe(take(1), map(result => result === true))
}
