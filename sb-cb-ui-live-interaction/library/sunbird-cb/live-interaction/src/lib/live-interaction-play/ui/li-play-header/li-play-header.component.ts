import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core'
import { LiPlayView } from '../../models/li-play.model'
import { liToMillis } from '../../services/li-clock'
import { LiIcons } from '../../services/li-icons'
import { liSessionDay } from '../../services/li-session-day'
import { LI_PLAY_DEFAULT_LABELS, LiPlayLabels } from '../../tokens/li-play.tokens'

export type LiPlayHeaderLabels = Pick<LiPlayLabels, 'back' | 'coordinatorView' | 'stageView' | 'questions' | 'question' | 'createdOn'
  | 'sessionDateTime'>

/**
 * The page header (screens spec §2.1): back arrow and form title, "14 Questions · Session Date and Time Dec 22, 2026,
 * 10:00 - 12:00" (Created On when the host gives no session date), and the Coordinator | Stage View switch. Clicking the other side emits viewChange; the host opens that view.
 */
@Component({
  selector: 'sb-uic-li-play-header',
  templateUrl: './li-play-header.component.html',
  styleUrls: ['./li-play-header.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiPlayHeaderComponent {
  @Input() title = ''
  @Input() questionCount: number | null = null
  /** ISO date-time */
  @Input() createdOn: string | null = null
  /** the batch session's day, 'YYYY-MM-DD'; shown in place of createdOn when given */
  @Input() sessionDate: string | null = null
  /** e.g. '10:00' */
  @Input() sessionStart: string | null = null
  /** e.g. '12:00' */
  @Input() sessionEnd: string | null = null
  @Input() view: LiPlayView = 'coordinator'
  @Input() showBack = true
  /** the Coordinator | Stage View switch; the hosts turn it off once the session has ended */
  @Input() showViewSwitch = true
  @Input() labels: LiPlayHeaderLabels = LI_PLAY_DEFAULT_LABELS

  @Output() back = new EventEmitter<void>()
  @Output() viewChange = new EventEmitter<LiPlayView>()

  // registers the li: icons the meta line uses (questions, calendar)
  constructor(_icons: LiIcons) {}

  get questionsText(): string {
    if (this.questionCount === null || this.questionCount === undefined) {
      return ''
    }
    return `${this.questionCount} ${this.questionCount === 1 ? this.labels.question : this.labels.questions}`
  }

  /** createdOn as epoch ms; null when missing or not a date, so the created part is left out */
  get createdAt(): number | null {
    return liToMillis(this.createdOn)
  }

  /** the session day as a local date; null when there is none, so the header falls back to Created On */
  get sessionDay(): Date | null {
    return liSessionDay(this.sessionDate)
  }

  /** "10:00 - 12:00", "10:00", or '' */
  get sessionTimes(): string {
    const start = (this.sessionStart || '').trim()
    const end = (this.sessionEnd || '').trim()
    return start && end ? `${start} - ${end}` : start || end
  }

  select(view: LiPlayView): void {
    if (view !== this.view) {
      this.viewChange.emit(view)
    }
  }
}
