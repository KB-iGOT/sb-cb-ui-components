import { Component, Inject, OnDestroy } from '@angular/core'
import { MatDialog, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog'
import { ConfirmationDialogComponent } from '../../../dialog-components/confirmation-dialog/confirmation-dialog.component'
import { questionPlainText } from '../../service/ai-question-nodes'
import { blankNumberOf, buildQuestionsCsv } from '../../service/ai-questions-csv'

export interface IAiDuplicateQuestion {
  /** The question as a learner reads it, without markup. */
  text: string
  qType: string
}

export interface IAiQuestionsPreviewData {
  /** The generated questions that can be added, as question metadata, in the job's order. */
  questions: any[]
  /** Generated questions left out because the assessment already has them. */
  duplicates: IAiDuplicateQuestion[]
  /** Generated questions that fail the checks a question written by hand must pass, each with why. */
  skipped: Array<{ text: string, reason: string }>
  /** Generated questions left out because the section holds no more. */
  overLimitCount: number
  /** Question weightage assessments tag each question with a level, shown here and written to the CSV. */
  isQuestionWeightage?: boolean
}

/** What the author chose. The dialog closes with nothing when they cancel. */
export interface IAiQuestionsPreviewResult {
  action: 'ADD' | 'DOWNLOAD'
}

interface IPreviewOption {
  text: string
  /** Whether a choice option is correct; left out for FTB and MTF, which number their options instead. */
  correct?: boolean
  /** The blank an FTB option fills, or the text an MTF option matches. */
  tag?: string
}

interface IPreviewQuestion {
  text: string
  typeName: string
  level?: string
  marks?: number
  options: IPreviewOption[]
}

/** The longest Download CSV waits for the browser's save window, which a browser that saves without asking never opens. */
const DOWNLOAD_WAIT = 3000
/** How long the file's object URL is kept, the time FileSaver.js allows. */
const OBJECT_URL_LIFETIME = 40 * 1000

const QUESTION_TYPE_NAMES: Record<string, string> = {
  'MCQ-SCA': 'Single Selection MCQ',
  'MCQ-MCA': 'Multiple Selection MCQ',
  'MCQ-MCA-W': 'Weightage Single Choice',
  FTB: 'Fill in the Blanks',
  MTF: 'Match the Following',
  'MCQ-SCA-TF': 'True and False',
}

/**
 * Shows the questions AI generated before any of them are added. The author adds them (and gets the
 * CSV), only downloads the CSV, or cancels; cancelling asks first, as the questions are then lost.
 */
@Component({
  selector: 'sb-uic-ai-questions-preview',
  templateUrl: './ai-questions-preview.component.html',
  styleUrls: ['./ai-questions-preview.component.scss'],
  standalone: false
})
export class AiQuestionsPreviewComponent implements OnDestroy {
  readonly questions: IPreviewQuestion[]
  /** Set from Download CSV until the browser has taken the file, while the buttons wait. */
  downloading = false
  private downloadWait?: ReturnType<typeof setTimeout>
  private onWindowBlur?: () => void

  constructor(
    public dialogRef: MatDialogRef<AiQuestionsPreviewComponent, IAiQuestionsPreviewResult>,
    @Inject(MAT_DIALOG_DATA) public data: IAiQuestionsPreviewData,
    private dialog: MatDialog
  ) {
    this.questions = data.questions.map(question => this.toPreview(question))
  }

  get subtitle(): string {
    const count = this.questions.length
    if (!count) {
      return 'None of the generated questions can be added.'
    }
    return `AI generated ${count} new ${count === 1 ? 'question' : 'questions'}. Review them, then add them to the `
      + 'section or download them as a CSV file.'
  }

  get addLabel(): string {
    const count = this.questions.length
    return `Add ${count} ${count === 1 ? 'question' : 'questions'} & download CSV`
  }

  /** "1 generated question is" / "3 generated questions are" */
  countOf(count: number, singular: string, plural: string): string {
    return `${count} generated ${count === 1 ? singular : plural}`
  }

  typeName(qType: string): string {
    return QUESTION_TYPE_NAMES[qType] || qType
  }

  addAndDownload(): void {
    this.downloadCsv()
    this.dialogRef.close({ action: 'ADD' })
  }

  /**
   * The browser tells the page nothing about a download, and when it asks where to save, its save
   * window can take a few seconds to open. The page loses focus once that window opens, so this stays
   * open showing progress until then, or for DOWNLOAD_WAIT when the browser saves without asking.
   */
  downloadOnly(): void {
    if (this.downloading) {
      return
    }
    this.downloading = true
    this.downloadCsv()
    const close = () => {
      this.stopWaitingForDownload()
      this.dialogRef.close({ action: 'DOWNLOAD' })
    }
    this.downloadWait = setTimeout(close, DOWNLOAD_WAIT)
    this.onWindowBlur = close
    window.addEventListener('blur', close)
  }

  ngOnDestroy(): void {
    this.stopWaitingForDownload()
  }

  private stopWaitingForDownload(): void {
    clearTimeout(this.downloadWait)
    if (this.onWindowBlur) {
      window.removeEventListener('blur', this.onWindowBlur)
      this.onWindowBlur = undefined
    }
  }

  /** Asks before letting the questions go, as nothing keeps them once this closes. */
  cancel(): void {
    if (!this.questions.length) {
      this.dialogRef.close()
      return
    }
    this.dialog.open(ConfirmationDialogComponent, {
      width: '500px',
      data: {
        planeDescription: 'All the generated questions will be lost if you cancel. Download the CSV first if you '
          + 'want to keep them.',
        iconName: 'warning',
        type: 'warning',
        buttonsPositionClass: 'justify-center items-center',
        buttons: [
          { text: 'Go back', classes: 'btn-out-line', response: false },
          { text: 'Yes, cancel', classes: 'succes-button', response: true },
        ],
      },
      autoFocus: false,
    }).afterClosed().subscribe((discard: boolean) => {
      if (discard === true) {
        this.dialogRef.close()
      }
    })
  }

  private downloadCsv(): void {
    const csv = buildQuestionsCsv(this.data.questions, { withTagging: this.data.isQuestionWeightage })
    // The byte order mark lets Excel read the file as UTF-8, which questions in Indian languages need
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `ai_generated_questions_${this.timestamp()}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    // Kept for a while, as a browser that asks where to save may read the file only once a place is chosen
    setTimeout(() => URL.revokeObjectURL(url), OBJECT_URL_LIFETIME)
  }

  /** The local date and time, as 2026-12-02_14-05. */
  private timestamp(): string {
    const now = new Date()
    const pad = (value: number) => String(value).padStart(2, '0')
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}`
  }

  private toPreview(question: any): IPreviewQuestion {
    const options: any[] = question.editorState?.options || []
    return {
      text: questionPlainText(question.body || question.name),
      typeName: this.typeName(question.qType),
      level: this.data.isQuestionWeightage ? question.questionLevel : undefined,
      marks: this.data.isQuestionWeightage ? question.totalMarks : undefined,
      options: options.map((option, index) => this.toPreviewOption(question.qType, option, index)),
    }
  }

  private toPreviewOption(qType: string, option: any, index: number): IPreviewOption {
    const text = questionPlainText(option.value?.body)
    if (qType === 'MTF') {
      return { text, tag: questionPlainText(option.answer) }
    }
    if (qType === 'FTB') {
      const blank = blankNumberOf(option.answer, index)
      return { text, tag: blank ? `Blank ${blank}` : 'Distractor' }
    }
    return { text, correct: option.answer === true }
  }
}
