import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core'
import { LiTextAnswerItem } from '../../models/li-play.model'

interface LiTextAnswerCard extends LiTextAnswerItem {
  /** stable while newer answers are added at the top */
  key: string
}

/**
 * Open-ended answers as cards (screens spec §3.3): the text, and the name and time when names are shown. Newest
 * first; a new card slides in. Every field is shown as text, never as HTML (runtime spec §6.8).
 */
@Component({
  selector: 'sb-uic-li-text-answers',
  templateUrl: './li-text-answers.component.html',
  styleUrls: ['./li-text-answers.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiTextAnswersComponent implements OnChanges {
  /** newest first */
  @Input() items: LiTextAnswerItem[] | null = null
  /** false on the stage and in reports: no names (R3) */
  @Input() showNames = true
  /** 1 to 3 */
  @Input() columns = 2
  @Input() emptyLabel: string | null = null
  /** in place of the name when names are hidden, e.g. "Anonymous"; nothing when null */
  @Input() anonymousLabel: string | null = null
  /** at most this many cards until View more; every card when null */
  @Input() limit: number | null = null
  @Input() viewMoreLabel: string | null = null
  @Input() viewLessLabel: string | null = null

  cards: LiTextAnswerCard[] = []
  /** View more was pressed */
  expanded = false

  /** the limit as a whole number, or null for none */
  get max(): number | null {
    const limit = Math.floor(Number(this.limit))
    return this.limit !== null && this.limit !== undefined && isFinite(limit) && limit > 0 ? limit : null
  }

  /** more cards than the limit */
  get hasMore(): boolean {
    const max = this.max
    return max !== null && this.cards.length > max
  }

  get shown(): LiTextAnswerCard[] {
    return this.hasMore && !this.expanded ? this.cards.slice(0, this.max!) : this.cards
  }

  toggleMore(): void {
    this.expanded = !this.expanded
  }

  get columnCount(): number {
    return Math.min(3, Math.max(1, Math.floor(Number(this.columns) || 1)))
  }

  ngOnChanges(): void {
    const items = this.items || []
    this.cards = items.map((item, index) => ({ ...item, key: `${items.length - index}|${item.text}` }))
  }

  who(card: LiTextAnswerCard): string | null {
    if (this.showNames) {
      return card.name || this.anonymousLabel
    }
    // names hidden (stage, learners): the answer alone, no "Anonymous" under it
    return null
  }

  trackByKey(_index: number, card: LiTextAnswerCard): string {
    return card.key
  }
}
