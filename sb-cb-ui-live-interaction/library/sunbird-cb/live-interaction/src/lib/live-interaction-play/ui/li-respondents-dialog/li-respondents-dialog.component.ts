import { ChangeDetectionStrategy, Component, Inject } from '@angular/core'
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog'
import { LI_PLAY_DEFAULT_LABELS, LiPlayLabels } from '../../tokens/li-play.tokens'
import { LiRespondentGroup, LiRespondentGroupRow, liSpacedLetters } from '../li-respondent-groups/li-respondent-groups.component'

export type LiRespondentsDialogLabels = Pick<LiPlayLabels, 'closeLabel' | 'respondentsCorrect' | 'respondentsIncorrect'>

export interface LiRespondentsDialogData {
  /** a snapshot of the group when "+N more" was clicked; the dialog does not update live */
  group: LiRespondentGroup
  labels?: LiRespondentsDialogLabels
}

/**
 * Everyone in one "Who responded" group (screens spec, Who responded): the option's letter and text (or ✓ Correct /
 * ✕ Incorrect) with the count, a scrollable list of names (no avatar, no time; a Correct/Incorrect group adds each
 * person's options, e.g. "A, C"), and Close. Opened from a card's "+N more".
 */
@Component({
  selector: 'sb-uic-li-respondents-dialog',
  templateUrl: './li-respondents-dialog.component.html',
  styleUrls: ['./li-respondents-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiRespondentsDialogComponent {
  readonly group: LiRespondentGroup
  readonly labels: LiRespondentsDialogLabels

  constructor(
    private readonly dialogRef: MatDialogRef<LiRespondentsDialogComponent>,
    @Inject(MAT_DIALOG_DATA) data: LiRespondentsDialogData,
  ) {
    this.group = data.group
    this.labels = data.labels || LI_PLAY_DEFAULT_LABELS
  }

  /** the letters with spaces, "A C", shown on the right of the name */
  spacedLetters(row: LiRespondentGroupRow): string {
    return liSpacedLetters(row.letters)
  }

  trackByRow(_index: number, row: LiRespondentGroupRow): string {
    return row.person.userId
  }

  close(): void {
    this.dialogRef.close()
  }
}
