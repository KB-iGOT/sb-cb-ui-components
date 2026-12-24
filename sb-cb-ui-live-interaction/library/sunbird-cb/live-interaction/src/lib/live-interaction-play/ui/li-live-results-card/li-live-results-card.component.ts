import { ChangeDetectionStrategy, Component, Input } from '@angular/core'
import { LiPlayQuestion, LiResults, LiTextAnswerItem } from '../../models/li-play.model'
import { LiStatusPillKind } from '../li-status-pill/li-status-pill.component'

/** Everything the live results card shows; the coordinator and the stage build it from the store */
export interface LiLiveResultsCardState {
  /** null: nothing to show yet */
  question: LiPlayQuestion | null
  /** "N responded" */
  responded: number
  status: { kind: LiStatusPillKind, label: string } | null
  /** "Single choice · 34 answered · 120s timer" */
  meta: string
  /** the countdown shows for the live question */
  showCountdown: boolean
  endsAt: number | string | null
  clockOffset: number
  /** answers are closed: the countdown stops */
  closed: boolean
  /** the countdown reads ending soon under this many seconds */
  endingSoonSec: number
  results: LiResults | null
  revealed: boolean
  /** the answer key, lined up with the question's option ids */
  correctIds: string[]
  /** open-ended answers, newest first */
  textItems: LiTextAnswerItem[]
  /** false on the stage (R3) */
  showNames: boolean
  /** learners connected */
  joined: number
  /** the footer's right side reads Results closed */
  resultsClosed: boolean
}

export interface LiLiveResultsCardLabels {
  liveResults: string
  liveResultsHint: string
  responded: string
  learnersJoined: string
  responsesReceived: string
  resultsClosed: string
  noTimeLimit: string
  endingSoon: string
  noResponses: string
  anonymous: string
  noQuestions: string
}

/**
 * The live results card (screens spec §2.3): the header ("Live results", "● N responded", the hint, a status pill),
 * the question card with its countdown and results, and the footer ("N learners joined · N responses received",
 * Results closed). The coordinator's deck and the stage (full width) show it.
 */
@Component({
  selector: 'sb-uic-li-live-results-card',
  templateUrl: './li-live-results-card.component.html',
  styleUrls: ['./li-live-results-card.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiLiveResultsCardComponent {
  @Input() state: LiLiveResultsCardState | null = null
  @Input() labels: LiLiveResultsCardLabels = {
    liveResults: 'Live results',
    liveResultsHint: '',
    responded: 'responded',
    learnersJoined: '{n} learners joined',
    responsesReceived: '{n} responses received',
    resultsClosed: 'Results closed',
    noTimeLimit: 'No time limit',
    endingSoon: 'Ending soon',
    noResponses: 'No responses yet',
    anonymous: 'Anonymous',
    noQuestions: '',
  }
  /** the line under the title (coordinator only) */
  @Input() showHint = true
  /** projector sizes */
  @Input() large = false

  get footer(): string {
    const state = this.state
    if (!state) {
      return ''
    }
    return `${this.labels.learnersJoined.replace('{n}', String(state.joined))} · `
      + this.labels.responsesReceived.replace('{n}', String(state.responded))
  }
}
