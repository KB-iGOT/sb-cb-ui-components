import { ChangeDetectionStrategy, Component, Input } from '@angular/core'
import { LiPlayQuestion } from '../../models/li-play.model'

/**
 * 'present': the coordinator's deck and the stage; 'answer' / 'review': the learner (its answer input comes with the
 * learner container).
 */
export type LiQuestionCardMode = 'present' | 'answer' | 'review'

/**
 * One question (screens spec §3.3): the Q badge, a meta line ("Single choice · 34 answered · 120s timer"), a slot on
 * the right for the countdown ([liCardAside]), the question's rich text (sanitized) and, below it, the projected
 * results or answer area. The text fades in when the question changes.
 */
@Component({
  selector: 'sb-uic-li-question-card',
  templateUrl: './li-question-card.component.html',
  styleUrls: ['./li-question-card.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiQuestionCardComponent {
  @Input() question: LiPlayQuestion | null = null
  @Input() mode: LiQuestionCardMode = 'present'
  /** 0-based; the question's own index when null */
  @Input() index: number | null = null
  @Input() meta = ''
  /** projector sizes (stage) */
  @Input() large = false

  get badge(): string {
    const index = this.index !== null ? this.index : this.question ? this.question.index : null
    return index !== null && index >= 0 ? `Q${index + 1}` : 'Q'
  }

  /** a list of one, keyed by the question, so the text is re-created (and fades in) when the question changes */
  get shown(): LiPlayQuestion[] {
    return this.question ? [this.question] : []
  }

  trackByQuestion(_index: number, question: LiPlayQuestion): string {
    return `${question.index}|${question.questionId}`
  }
}
