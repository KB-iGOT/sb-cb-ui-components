import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  computed,
  signal,
} from '@angular/core'
import { MatDialog } from '@angular/material/dialog'
import { Observable, Subscription } from 'rxjs'
import { take } from 'rxjs/operators'
import {
  LiPerson,
  LiPlayQuestion,
  LiReportQuestion,
  LiResults,
  LiTextAnswerItem,
} from '../../models/li-play.model'
import { liOptionCounts, liOptionImageAlt } from '../../services/rts-adapter'
import { LI_PLAY_DEFAULT_LABELS, LiPlayLabels } from '../../tokens/li-play.tokens'
import { liPercent } from '../li-option-bars/li-option-bars.component'
import { liQuestionTypeLabel } from '../li-question-list/li-question-list.component'
import { LiRespondentGroup, LiRespondentGroupRow } from '../li-respondent-groups/li-respondent-groups.component'
import {
  LiRespondentsDialogComponent,
  LiRespondentsDialogData,
} from '../li-respondents-dialog/li-respondents-dialog.component'

/** Loads who responded to a question: with optionId, who chose that option; without it, everyone (B8) */
export type LiRespondentsLoader = (questionIndex: number, optionId?: string) => Observable<LiPerson[]>

/** What a report card did, for the container's telemetry */
export interface LiReportAction {
  /** open / close: Who responded; option: an answer was tapped; retry: respondents loaded again after an error */
  action: 'open' | 'close' | 'option' | 'retry'
  /** 0-based */
  questionIndex: number
  /** the tapped option (option), or the option whose respondents are retried */
  optionId?: string
}

/** One request's state in the respondents panel */
export interface LiRespondentsState {
  status: 'loading' | 'ready' | 'error'
  people: LiPerson[]
}

/** An option in the respondents panel's left column */
export interface LiReportOptionRow {
  id: string
  /** rich text, shown sanitized */
  text: string
  /** an image option */
  imageUrl?: string | null
  count: number
  correct: boolean
}

/** how many responded, 0 when the report does not say or the question did not run */
export function liReportTotal(report: LiReportQuestion | null | undefined): number {
  const total = report ? Number(report.total) : 0
  return isFinite(total) && total > 0 ? Math.floor(total) : 0
}

/**
 * "N% correct" for a graded question: the report's correctCount over the responses; for a graded single choice
 * without it, the correct option's count over the responses. null when it is not known (poll, word cloud,
 * open-ended, multiple choice without correctCount, no responses).
 */
export function liReportPercentCorrect(question: LiPlayQuestion | null | undefined,
                                       report: LiReportQuestion | null | undefined): number | null {
  const total = liReportTotal(report)
  if (!question || !question.graded || !report || !total) {
    return null
  }
  const correctCount = Number(report.correctCount)
  if (report.correctCount !== undefined && report.correctCount !== null && isFinite(correctCount) && correctCount >= 0) {
    return liPercent(correctCount, total)
  }
  if (question.type === 'SINGLE' && question.correctIds.length) {
    const at = question.options.findIndex(option => option.id === question.correctIds[0])
    if (at >= 0) {
      return liPercent(liOptionCounts(question.options, report.counts)[at], total)
    }
  }
  return null
}

/** "Single choice · graded", "Multiple choice · graded", "Single choice · poll", "Word cloud", "Open-ended" */
export function liReportTypeLine(question: LiPlayQuestion | null | undefined, labels: LiPlayLabels): string {
  const type = liQuestionTypeLabel(question, labels)
  if (question && (question.type === 'SINGLE' || question.type === 'MULTI')) {
    return `${type} · ${question.graded ? labels.graded : labels.poll}`
  }
  return type
}

const LI_REPORT_TYPE_ICONS: Record<string, string> = {
  SINGLE: 'radio_button_checked',
  MULTI: 'check_box',
  WORD_CLOUD: 'cloud_queue',
  TEXT: 'notes',
}

/** the cache key of a request: the option id, or '*' for everyone */
function cacheKey(optionId: string | null): string {
  return optionId === null ? '*' : `o:${optionId}`
}

/** the letters of the chosen options, in the options' order: ['A', 'C'] */
function chosenLetters(question: LiPlayQuestion, ids: string[]): string[] {
  return question.options
    .map((option, index) => ids.indexOf(option.id) >= 0 ? String.fromCharCode(65 + index) : '')
    .filter(letter => !!letter)
}

function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every(id => b.indexOf(id) >= 0)
}

/**
 * The ✓ Correct and ✕ Incorrect groups of a graded multiple choice's respondents, each row "Name (A, B, D)". The
 * verdict is the server's isCorrect, or, without it, the choice compared with the key. A person with neither a
 * choice nor a verdict is left out; [] when nobody has either, so the plain list shows instead.
 */
export function liReportVerdictGroups(question: LiPlayQuestion, people: LiPerson[],
                                      labels: Pick<LiPlayLabels, 'respondentsCorrect' | 'respondentsIncorrect'>): LiRespondentGroup[] {
  const rows: LiRespondentGroupRow[] = people
    .filter(person => (person.choice || []).length > 0 || typeof person.isCorrect === 'boolean')
    .map(person => {
      const choice = person.choice || []
      const verdict = typeof person.isCorrect === 'boolean' ? person.isCorrect : sameIds(choice, question.correctIds)
      return { person, time: '', letters: chosenLetters(question, choice).join(', '), verdict }
    })
  if (!rows.length) {
    return []
  }
  const right = rows.filter(row => row.verdict)
  const wrong = rows.filter(row => !row.verdict)
  return [
    { id: 'correct', kind: 'correct', text: labels.respondentsCorrect, correct: true, count: right.length, rows: right },
    { id: 'incorrect', kind: 'incorrect', text: labels.respondentsIncorrect, correct: false, count: wrong.length, rows: wrong },
  ]
}

let liReportQuestionSeq = 0

/**
 * One question of the report (screens spec §2.5, frames 13–14): purple number badge, the question, its type line,
 * "N responses" and "N% correct", the results (purple / green bars, word cloud, open-ended answer cards with
 * the learner's name, six until View more) and the coordinator-only "Who responded" drill-down (not for open-ended). Respondents load on demand through respondentsLoader, once per
 * question and option; each request has its own loading, empty and error (Retry) state. Without a loader, or with
 * no responses, the toggle is hidden.
 */
@Component({
  selector: 'sb-uic-li-report-question',
  templateUrl: './li-report-question.component.html',
  styleUrls: ['./li-report-question.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiReportQuestionComponent implements OnChanges, OnDestroy {
  @Input() question: LiPlayQuestion | null = null
  /** null: the question did not run, so it has no responses */
  @Input() report: LiReportQuestion | null = null
  @Input() respondentsLoader: LiRespondentsLoader | null = null
  @Input() labels: LiPlayLabels = LI_PLAY_DEFAULT_LABELS

  @Output() reportAction = new EventEmitter<LiReportAction>()

  /** the Who responded panel is open */
  readonly open = signal(false)
  /** the selected option in the panel; null for everyone (word cloud, open-ended) */
  readonly selected = signal<string | null>(null)
  private readonly cache = signal<Record<string, LiRespondentsState>>({})

  /** the people for the panel's selection, as far as they have loaded */
  readonly current = computed<LiRespondentsState>(() =>
    this.cache()[cacheKey(this.selected())] || { status: 'loading', people: [] })

  /** a graded multiple choice with a key: its respondents show as ✓ Correct and ✕ Incorrect, with their choices */
  private readonly verdictQuestion = signal<LiPlayQuestion | null>(null)
  private readonly verdictLabels = signal<LiPlayLabels>(LI_PLAY_DEFAULT_LABELS)

  /** the selection's people as Correct / Incorrect groups; [] when the question is not a graded multiple choice */
  readonly verdictGroups = computed<LiRespondentGroup[]>(() => {
    const question = this.verdictQuestion()
    const people = this.current().people
    return question && people.length ? liReportVerdictGroups(question, people, this.verdictLabels()) : []
  })

  readonly uid = `li-rq-${++liReportQuestionSeq}`

  total = 0
  results: LiResults | null = null
  textItems: LiTextAnswerItem[] = []
  typeLine = ''
  typeIcon = ''
  responsesText = ''
  /** "80% correct", or null */
  correctText: string | null = null
  optionRows: LiReportOptionRow[] = []

  private readonly subs = new Map<string, Subscription>()

  constructor(private readonly dialog: MatDialog) {}

  get isChoice(): boolean {
    return !!this.question && (this.question.type === 'SINGLE' || this.question.type === 'MULTI')
  }

  /** the panel's option list: single choice and polls; a graded multiple choice lists everyone, Correct / Incorrect */
  get showsOptions(): boolean {
    return this.isChoice && !this.verdictQuestion()
  }

  /** open-ended: each card carries its learner's name, so there is no Who responded */
  get isText(): boolean {
    return !!this.question && this.question.type === 'TEXT'
  }

  /** a word cloud: each person in Who responded shows the words they sent */
  get isWordCloud(): boolean {
    return !!this.question && this.question.type === 'WORD_CLOUD'
  }

  get number(): number {
    return this.question ? this.question.index + 1 : 0
  }

  ngOnChanges(): void {
    const question = this.question
    const report = this.report
    const labels = this.labels
    this.total = liReportTotal(report)
    this.results = report ? { total: this.total, counts: report.counts, words: report.words } : null
    this.textItems = (report && Array.isArray(report.textAnswers) ? report.textAnswers : [])
      .filter(answer => !!answer && typeof answer.text === 'string')
      .map(answer => answer.name ? { text: answer.text, name: answer.name } : { text: answer.text })
    this.typeLine = liReportTypeLine(question, labels)
    this.typeIcon = question ? LI_REPORT_TYPE_ICONS[question.type] || '' : ''
    this.responsesText = (this.total === 1 ? labels.reportResponse : labels.reportResponses).replace('{n}', String(this.total))
    const percent = liReportPercentCorrect(question, report)
    this.correctText = percent === null ? null : labels.reportCorrect.replace('{n}', String(percent))
    if (question && this.isChoice) {
      const counts = liOptionCounts(question.options, report ? report.counts : null)
      this.optionRows = question.options.map((option, index) => ({
        id: option.id,
        text: option.text,
        imageUrl: option.imageUrl || null,
        count: counts[index],
        correct: question.correctIds.indexOf(option.id) >= 0,
      }))
    } else {
      this.optionRows = []
    }
    const verdict = !!question && question.type === 'MULTI' && question.graded && question.correctIds.length > 0
    this.verdictQuestion.set(verdict ? question : null)
    this.verdictLabels.set(labels)
  }

  ngOnDestroy(): void {
    this.subs.forEach(sub => sub.unsubscribe())
    this.subs.clear()
  }

  /**
   * Who responded / Hide respondents (only with responses, never open-ended). The panel opens on the first option;
   * a graded multiple choice has no option list, so it loads everyone who answered the question.
   */
  toggle(): void {
    if (!this.question || !this.respondentsLoader || !this.total || this.isText) {
      return
    }
    const index = this.question.index
    if (this.open()) {
      this.open.set(false)
      this.reportAction.emit({ action: 'close', questionIndex: index })
      return
    }
    const first = this.showsOptions && this.optionRows.length ? this.optionRows[0].id : null
    this.selected.set(first)
    this.open.set(true)
    this.reportAction.emit({ action: 'open', questionIndex: index })
    this.ensure(first)
  }

  /** an answer was tapped: its people show, loaded once */
  selectOption(optionId: string): void {
    if (!this.question || optionId === this.selected()) {
      return
    }
    this.selected.set(optionId)
    this.reportAction.emit({ action: 'option', questionIndex: this.question.index, optionId })
    this.ensure(optionId)
  }

  /** Retry after the selection's respondents failed to load */
  retry(): void {
    if (!this.question) {
      return
    }
    const optionId = this.selected()
    const action: LiReportAction = { action: 'retry', questionIndex: this.question.index }
    if (optionId !== null) {
      action.optionId = optionId
    }
    this.reportAction.emit(action)
    this.load(optionId)
  }

  /** a Correct / Incorrect group's "+N more": everyone in it, in a popup */
  openRespondents(group: LiRespondentGroup): void {
    this.dialog.open<LiRespondentsDialogComponent, LiRespondentsDialogData>(LiRespondentsDialogComponent, {
      width: '420px',
      autoFocus: false,
      ariaLabelledBy: 'li-rd-title',
      data: { group, labels: this.labels },
    })
  }

  /** an option image's alt: its text, or "Option {n}" for an image-only option */
  imageAlt(text: string, index: number): string {
    return liOptionImageAlt(text, index, this.labels.optionImageAlt)
  }

  trackByOption(_index: number, row: LiReportOptionRow): string {
    return row.id
  }

  trackByUser(index: number, person: LiPerson): string {
    return person && person.userId ? person.userId : String(index)
  }

  /** loads the selection's people unless they are loaded, loading or failed (a failure waits for Retry) */
  private ensure(optionId: string | null): void {
    if (!this.cache()[cacheKey(optionId)]) {
      this.load(optionId)
    }
  }

  private load(optionId: string | null): void {
    const loader = this.respondentsLoader
    const question = this.question
    if (!loader || !question) {
      return
    }
    const key = cacheKey(optionId)
    const previous = this.subs.get(key)
    if (previous) {
      previous.unsubscribe()
      this.subs.delete(key)
    }
    this.setState(key, { status: 'loading', people: [] })
    let source: Observable<LiPerson[]>
    try {
      source = optionId === null ? loader(question.index) : loader(question.index, optionId)
    } catch {
      this.setState(key, { status: 'error', people: [] })
      return
    }
    if (!source || typeof source.subscribe !== 'function') {
      this.setState(key, { status: 'error', people: [] })
      return
    }
    const sub = source.pipe(take(1)).subscribe({
      next: people => this.setState(key, {
        status: 'ready',
        people: (Array.isArray(people) ? people : []).filter(person => !!person),
      }),
      error: () => this.setState(key, { status: 'error', people: [] }),
      complete: () => {
        // a source that completes without a value: nobody
        if (this.cache()[key] && this.cache()[key].status === 'loading') {
          this.setState(key, { status: 'ready', people: [] })
        }
      },
    })
    if (!sub.closed) {
      this.subs.set(key, sub)
    }
  }

  private setState(key: string, state: LiRespondentsState): void {
    this.cache.update(cache => ({ ...cache, [key]: state }))
  }
}
