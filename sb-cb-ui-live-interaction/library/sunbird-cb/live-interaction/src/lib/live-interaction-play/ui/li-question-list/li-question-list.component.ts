import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core'
import { LiPlayQuestion, LiQuestionRunStatus } from '../../models/li-play.model'
import { liOptionImageAlt } from '../../services/rts-adapter'

export interface LiQuestionListLabels {
  /** an image-only option's alt; {n} is its number */
  optionImageAlt?: string
  typeSingle: string
  typeMulti: string
  typeText: string
  typeWordCloud: string
  currentlyShowing: string
  completed: string
  showOptions: string
  hideOptions: string
  textAnswerHint: string
  wordCloudHint: string
}

/** "Single choice", "Multiple choice", "Open-ended", "Word cloud" */
export function liQuestionTypeLabel(question: Pick<LiPlayQuestion, 'type'> | null | undefined,
                                    labels: Pick<LiQuestionListLabels, 'typeSingle' | 'typeMulti' | 'typeText' | 'typeWordCloud'>): string {
  switch (question ? question.type : null) {
    case 'SINGLE': return labels.typeSingle
    case 'MULTI': return labels.typeMulti
    case 'TEXT': return labels.typeText
    case 'WORD_CLOUD': return labels.typeWordCloud
    default: return ''
  }
}

/**
 * "Questions learners will see" (screens spec §2.3): one row per question with a chevron, the Q badge (filled for
 * the cursor), the type and the question text (clamped), and a Completed / Currently Showing chip. Clicking a row
 * selects it; the chevron opens its options read-only. The answer key is not shown, as the tab may be shared.
 */
@Component({
  selector: 'sb-uic-li-question-list',
  templateUrl: './li-question-list.component.html',
  styleUrls: ['./li-question-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiQuestionListComponent implements OnChanges {
  @Input() questions: LiPlayQuestion[] = []
  /** the selected question's index */
  @Input() cursor: number | null = null
  /** by question index */
  @Input() statuses: LiQuestionRunStatus[] = []
  @Input() expandable = true
  @Input() labels: LiQuestionListLabels = {
    typeSingle: 'Single choice',
    typeMulti: 'Multiple choice',
    typeText: 'Open-ended',
    typeWordCloud: 'Word cloud',
    currentlyShowing: 'Currently Showing',
    completed: 'Completed',
    showOptions: 'Show options',
    hideOptions: 'Hide options',
    textAnswerHint: 'Learners type their answer',
    wordCloudHint: 'Learners answer in 1 to 3 words',
  }

  /** an option image's alt: its text, or "Option {n}" for an image-only option */
  imageAlt(text: string, index: number): string {
    return liOptionImageAlt(text, index, this.labels.optionImageAlt || 'Option {n}')
  }

  /** a question index was clicked */
  @Output() questionSelect = new EventEmitter<number>()

  readonly expanded = new Set<number>()

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['questions'] && !changes['questions'].firstChange) {
      const size = (this.questions || []).length
      Array.from(this.expanded).filter(index => index >= size).forEach(index => this.expanded.delete(index))
    }
  }

  typeLabel(question: LiPlayQuestion): string {
    return liQuestionTypeLabel(question, this.labels)
  }

  statusOf(index: number): LiQuestionRunStatus {
    return (this.statuses || [])[index] || null
  }

  chipLabel(status: LiQuestionRunStatus): string {
    return status === 'showing' ? this.labels.currentlyShowing : this.labels.completed
  }

  isExpanded(index: number): boolean {
    return this.expanded.has(index)
  }

  toggle(index: number, event?: Event): void {
    if (event) {
      event.stopPropagation()
    }
    if (this.expanded.has(index)) {
      this.expanded.delete(index)
    } else {
      this.expanded.add(index)
    }
  }

  pick(index: number): void {
    this.questionSelect.emit(index)
  }

  trackByIndex(_index: number, question: LiPlayQuestion): number {
    return question.index
  }

  trackByOption(_index: number, option: { id: string }): string {
    return option.id
  }
}
