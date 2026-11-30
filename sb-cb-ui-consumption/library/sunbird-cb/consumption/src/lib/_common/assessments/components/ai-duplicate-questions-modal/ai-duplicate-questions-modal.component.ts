import { Component, Inject } from '@angular/core'
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog'

export interface IAiDuplicateQuestion {
  /** The question as a learner reads it, without markup. */
  text: string
  qType: string
}

export interface IAiDuplicateQuestionsModalData {
  /** Generated questions that were left out because the assessment already has them. */
  questions: IAiDuplicateQuestion[]
  /** How many of the generated questions are being added. */
  addedCount: number
}

const QUESTION_TYPE_NAMES: Record<string, string> = {
  'MCQ-SCA': 'Single Selection MCQ',
  'MCQ-MCA': 'Multiple Selection MCQ',
  'MCQ-MCA-W': 'Weightage Single Choice',
  FTB: 'Fill in the Blanks',
  MTF: 'Match the Following',
  'MCQ-SCA-TF': 'True and False',
}

/** Lists the generated questions that were not added because the assessment already has them. */
@Component({
  selector: 'sb-uic-ai-duplicate-questions-modal',
  templateUrl: './ai-duplicate-questions-modal.component.html',
  styleUrls: ['./ai-duplicate-questions-modal.component.scss'],
  standalone: false
})
export class AiDuplicateQuestionsModalComponent {
  constructor(
    public dialogRef: MatDialogRef<AiDuplicateQuestionsModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: IAiDuplicateQuestionsModalData
  ) { }

  get subtitle(): string {
    const count = this.data.questions.length
    return count === 1
      ? '1 generated question is already in this assessment, so it was not added again.'
      : `${count} generated questions are already in this assessment, so they were not added again.`
  }

  get addedMessage(): string {
    const count = this.data.addedCount
    if (!count) {
      return 'No new questions were added.'
    }
    return `${count} new ${count === 1 ? 'question is' : 'questions are'} being added.`
  }

  typeName(qType: string): string {
    return QUESTION_TYPE_NAMES[qType] || qType
  }
}
