import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output } from '@angular/core'
import { LiPlayQuestion, LiReport, LiReportQuestion, LiRunStatus } from '../../models/li-play.model'
import { LiIcons } from '../../services/li-icons'
import { LI_PLAY_DEFAULT_LABELS, LiPlayLabels } from '../../tokens/li-play.tokens'
import { LiReportAction, LiRespondentsLoader } from '../li-report-question/li-report-question.component'

/** What the Reports tab shows */
export type LiReportsView = 'waiting' | 'live' | 'unavailable' | 'loading' | 'error' | 'report'

/**
 * The Reports tab (screens spec §2.5). The server decides whether a run has ended (the store's status can lag, as
 * on a fresh page load), so the report loads whenever the tab opens outside a live run, and the view follows the
 * load: while live, a pointer to the Question Deck; then loading, the report, or its error; a load refused as
 * "not ended yet" (notEnded) shows the empty state. With nothing loaded: ENDED offers Retry, any other status the
 * empty state. Without a report API: "not available" once ENDED, else the empty state.
 */
export function liReportsView(status: LiRunStatus | null | undefined, available: boolean, loading: boolean,
                              error: boolean, report: LiReport | null | undefined, notEnded = false): LiReportsView {
  if (status === 'LIVE' || status === 'PAUSED') {
    return 'live'
  }
  if (!available) {
    return status === 'ENDED' ? 'unavailable' : 'waiting'
  }
  if (loading) {
    return 'loading'
  }
  if (report) {
    return 'report'
  }
  if (error) {
    return notEnded ? 'waiting' : 'error'
  }
  // ended with nothing loading and no report: no load is under way, so offer Retry rather than a spinner
  return status === 'ENDED' ? 'error' : 'waiting'
}

/**
 * The Reports tab body (screens spec §2.5): "QUESTION BY QUESTION" and one sb-uic-li-report-question per form
 * question, in form order; a question the report lacks shows 0 responses. The coordinator owns the loading and
 * passes its state in; this piece only shows it.
 */
@Component({
  selector: 'sb-uic-li-reports',
  templateUrl: './li-reports.component.html',
  styleUrls: ['./li-reports.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiReportsComponent implements OnChanges {
  @Input() status: LiRunStatus | null = null
  /** the host can load a report (LI_PLAY_HOST.getReport) */
  @Input() available = true
  @Input() loading = false
  @Input() error = false
  @Input() report: LiReport | null = null
  /** the form's questions, in form order */
  @Input() questions: LiPlayQuestion[] = []
  /** null: Who responded is hidden */
  @Input() respondentsLoader: LiRespondentsLoader | null = null
  @Input() labels: LiPlayLabels = LI_PLAY_DEFAULT_LABELS
  /** the load error's own text (a refusal such as "too many requests"); null: labels.reportsFailed */
  @Input() errorText: string | null = null
  /** the last load was refused because the run has not ended: shows the empty state, not an error */
  @Input() notEnded = false
  /** why the last download (the tab row's Download report) failed; null: it did not */
  @Input() downloadError: string | null = null

  /** Retry after "Couldn't load the report" */
  @Output() retry = new EventEmitter<void>()
  /** the Question Deck link while the run is live */
  @Output() openDeck = new EventEmitter<void>()
  /** a card's drill-down action, for telemetry */
  @Output() reportAction = new EventEmitter<LiReportAction>()

  view: LiReportsView = 'waiting'
  /** "Live now: see {deck}" around its link */
  liveHint = { before: '', after: '' }
  private byIndex = new Map<number, LiReportQuestion>()

  constructor(_icons: LiIcons) {}

  ngOnChanges(): void {
    this.view = liReportsView(this.status, this.available, this.loading, this.error, this.report, this.notEnded)
    const parts = (this.labels.reportsLive || '').split('{deck}')
    this.liveHint = { before: parts[0] || '', after: parts.slice(1).join('') }
    this.byIndex = new Map<number, LiReportQuestion>()
    const questions = this.report && Array.isArray(this.report.questions) ? this.report.questions : []
    questions.forEach(question => {
      if (question && typeof question.questionIndex === 'number') {
        this.byIndex.set(question.questionIndex, question)
      }
    })
  }

  /** the report's numbers for a form question; null when it did not run */
  reportFor(index: number): LiReportQuestion | null {
    return this.byIndex.get(index) || null
  }

  trackByIndex(_index: number, question: LiPlayQuestion): number {
    return question.index
  }
}
