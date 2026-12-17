import { ChangeDetectionStrategy, Component, Input } from '@angular/core'
import { LiPlayQuestion, LiResults, LiTextAnswerItem } from '../../models/li-play.model'
import { liOptionCounts } from '../../services/rts-adapter'

/**
 * The results visual for a question's type (screens spec §3.3): option bars for single / multiple choice, the word
 * cloud, or the open-ended answer cards.
 */
@Component({
  selector: 'sb-uic-li-results',
  templateUrl: './li-results.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiResultsComponent {
  @Input() question: LiPlayQuestion | null = null
  @Input() results: LiResults | null = null
  /** respondents; the bars' percentages are of this (results.total without it) */
  @Input() total: number | null = null
  @Input() revealed = false
  /** the answer key to colour once revealed (live) or always (report); the question's own when null */
  @Input() correctIds: string[] | null = null
  @Input() variant: 'live' | 'report' = 'live'
  /** open-ended answers, newest first */
  @Input() textItems: LiTextAnswerItem[] | null = null
  @Input() showNames = true
  @Input() columns = 2
  @Input() highlightId: string | null = null
  @Input() emptyLabel: string | null = null
  @Input() anonymousLabel: string | null = null
  /** open-ended: cards shown before View more; all when null */
  @Input() textLimit: number | null = null
  @Input() viewMoreLabel: string | null = null
  @Input() viewLessLabel: string | null = null
  @Input() correctLabel = 'Correct answer'

  get kind(): 'bars' | 'cloud' | 'text' | null {
    switch (this.question ? this.question.type : null) {
      case 'SINGLE':
      case 'MULTI':
        return 'bars'
      case 'WORD_CLOUD':
        return 'cloud'
      case 'TEXT':
        return 'text'
      default:
        return null
    }
  }

  get counts(): number[] {
    return this.question ? liOptionCounts(this.question.options, this.results ? this.results.counts : null) : []
  }

  get barTotal(): number | null {
    if (typeof this.total === 'number') {
      return this.total
    }
    return this.results && typeof this.results.total === 'number' ? this.results.total : null
  }

  get key(): string[] {
    return this.correctIds || (this.question ? this.question.correctIds : [])
  }
}
