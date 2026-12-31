import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  SimpleChanges,
  computed,
  effect,
  signal,
  untracked,
} from '@angular/core'
import { MatDialog } from '@angular/material/dialog'
import { Subscription } from 'rxjs'
import { LiAnswerValue, LiLearnerScreen, LiProgramInfo, LiSessionDay } from '../../models/li-learner.model'
import { LiContext, LiPlayQuestion, LiTextAnswerItem } from '../../models/li-play.model'
import { LiIcons } from '../../services/li-icons'
import { LiImageZoomService } from '../../services/li-image-zoom.service'
import { liAwaitsReveal, liHasAnswered } from '../../services/li-learner-screen'
import { LiLearnerSession } from '../../services/li-learner-session'
import { LI_TELEMETRY_ACTIONS, LiTelemetry, liQuestionTarget } from '../../services/li-telemetry'
import { liQuestionTypeLabel } from '../../ui/li-question-list/li-question-list.component'
import { liAskToLeave } from '../../ui/li-leave-dialog/li-leave-dialog.component'
import { liSameContext } from '../li-coordinator/li-coordinator.component'

/** the coordinator's join code: 6 digits */
export const LI_JOIN_CODE_LENGTH = 6

/** the NOT_RECORDED reasons that are not a failure to retry: the answer is on record, or answers are closed */
const SETTLED_REASONS = ['ALREADY_ANSWERED', 'ANSWERS_STOPPED']

/** The stage bar's status chip (the learner Figma's header pill) */
export interface LiStageChip {
  kind: 'waiting' | 'live' | 'reconnecting' | 'offline'
  label: string
}

/** one line of the learner's answer on Response recorded: an option (its HTML) or the learner's own words (text) */
export interface LiAnswerItem {
  html: string | null
  text: string
}

/** the screens the chip says LIVE on */
const LIVE_SCREENS: LiLearnerScreen[] = ['waiting', 'question', 'recorded', 'times-up', 'results', 'revealed']

/**
 * The learner's Live Interaction on the offline session player's stage (learner spec §3.3): every state from Not
 * started to Ended, with Join, the answer form, results, the reveal, the coordinator-away banner, reconnecting,
 * Connection lost (Rejoin), not enrolled and full.
 *
 * It owns nothing: LiLearnerSession (provided once at the portal's root) holds the connection, so the run carries on
 * in the PiP when the learner picks another resource or leaves the player. While the stage shows the session's own
 * Live Interaction, the PiP hides. If the learner is joined to another one, it asks to leave that one first.
 */
@Component({
  selector: 'sb-uic-li-participant',
  templateUrl: './li-participant.component.html',
  styleUrls: ['./li-participant.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [LiTelemetry],
  standalone: false,
})
export class LiParticipantComponent implements OnInit, OnChanges, OnDestroy {
  /** which Live Interaction of which batch session */
  @Input() context: LiContext | null = null
  /** the form's (resource's) title, for the header and the PiP */
  @Input() title = ''
  /** handed back on the PiP's Expand, e.g. the player URL at this resource */
  @Input() returnTo: any = null
  /** the program card while the learner waits for the coordinator; none without a title */
  @Input() program: LiProgramInfo | null = null
  /**
   * The offline session's day by the server's clock (the host works it out): upcoming says it opens that day, past shows
   * Session over; today or null offers Join as before
   */
  @Input() sessionDay: LiSessionDay | null = null

  /** Session complete's "Back to Program"; the button shows only when the host listens */
  @Output() readonly backToProgram = new EventEmitter<void>()
  /** Connection lost's "Back to Home"; the link shows only when the host listens */
  @Output() readonly backToHome = new EventEmitter<void>()

  readonly labels = this.session.config.labels
  readonly endingSoonSec = this.session.config.endingSoonSec
  /** Join asks for the coordinator's 6-digit code */
  readonly askCode = this.session.config.learnerJoinCode
  readonly codeLength = LI_JOIN_CODE_LENGTH

  /** the join code as typed: digits only, at most 6 */
  readonly code = signal('')
  readonly codeComplete = computed(() => this.code().length === LI_JOIN_CODE_LENGTH)
  /** Join is on: the code is complete when one is asked for */
  readonly canJoin = computed(() => !this.askCode || this.codeComplete())
  /** under the code field: the last Join's code was refused */
  readonly codeProblem = computed(() => {
    const problem = this.mine() ? this.session.codeProblem() : null
    if (problem === 'INVALID_CODE') {
      return this.labels.learnerCodeInvalid
    }
    if (problem === 'NOT_LIVE') {
      return this.labels.learnerCodeNotLive
    }
    return problem === 'TOO_MANY' ? this.labels.learnerCodeTooMany : null
  })

  /** the context this stage was given, as a signal for the computeds */
  private readonly contextSignal = signal<LiContext | null>(null)
  /** the sessionDay input, as a signal for the computeds */
  private readonly daySignal = signal<LiSessionDay | null>(null)

  /** the session holds this stage's Live Interaction (not another one the learner is joined to) */
  readonly mine = computed(() => {
    const own = this.contextSignal()
    return !!own && liSameContext(this.session.context(), own)
  })
  /** another Live Interaction is joined: the stage asks before switching */
  readonly busy = computed(() => !!this.contextSignal() && !this.mine() && this.session.joined())
  /**
   * Not the session's day: 'upcoming' (opens that day, no Join) or 'past' (Session over), and the stage does not open the Live
   * Interaction. A run the learner already joined here carries on.
   */
  readonly dayGate = computed<'upcoming' | 'past' | null>(() => {
    const day = this.daySignal()
    if (day !== 'upcoming' && day !== 'past') {
      return null
    }
    return this.mine() && this.session.joined() ? null : day
  })

  readonly screen = computed<LiLearnerScreen>(() => this.mine() ? this.session.screen() : 'idle')
  /**
   * Reconnecting while an open question is unanswered (Figma 08): the question stays on screen with the learner's
   * pick, and the button waits for the connection.
   */
  readonly holdQuestion = computed(() => {
    const push = this.session.store.push()
    return this.screen() === 'reconnecting' && !!push && push.answersOpen && !!this.session.question() && !this.answered()
  })
  /** the screen the stage shows: the question while holdQuestion, else the session's screen */
  readonly stageScreen = computed<LiLearnerScreen>(() => this.holdQuestion() ? 'question' : this.screen())
  /** the status chip: NOT STARTED, LIVE, RECONNECTING, OFFLINE; none before Join (unknown) or after the end */
  readonly statusChip = computed<LiStageChip | null>(() => {
    const screen = this.screen()
    if (screen === 'not-started') {
      return { kind: 'waiting', label: this.labels.pipNotStarted }
    }
    if (screen === 'started') {
      return this.session.preStatus() === 'LIVE' ? { kind: 'live', label: this.labels.pipLive } : null
    }
    if (LIVE_SCREENS.indexOf(screen) >= 0) {
      return { kind: 'live', label: this.labels.pipLive }
    }
    if (screen === 'reconnecting') {
      return { kind: 'reconnecting', label: this.labels.pipReconnecting }
    }
    return screen === 'lost' ? { kind: 'offline', label: this.labels.pipOffline } : null
  })
  /**
   * Started: a status lookup said LIVE, so the stage can say the coordinator has started. Without one (the learner
   * portal has no lookup) the stage only offers Join; validate then says whether the run is live.
   */
  readonly startedKnown = computed(() => this.session.preStatus() === 'LIVE')
  /**
   * Connect said the run is not live and no code is asked for: the stage says the coordinator has not started, with
   * Check again (connects again) in place of Join
   */
  readonly coordinatorNotStarted = computed(() => !this.askCode && this.mine() && this.session.codeProblem() === 'NOT_LIVE')
  /** minimized to the PiP: the stage shows a strip with Restore */
  readonly minimized = computed(() => this.mine() && this.session.minimized())
  /**
   * Minimize is offered while there is a run to follow in the PiP; not once it has ended (the PiP would only say
   * "Session ended" and close itself)
   */
  readonly canMinimize = computed(() => this.mine() && this.session.pipView() !== null && this.screen() !== 'ended')
  /** the browser lets the stage go full screen */
  readonly canFullscreen = typeof document !== 'undefined' && !!document.fullscreenEnabled
  /** the stage is the full-screen element */
  readonly fullscreen = signal(false)
  readonly question = this.session.question
  readonly push = this.session.store.push
  readonly paused = this.session.paused
  readonly joined = this.session.joined

  /** 1-based number of the live question, when the push says which it is */
  readonly questionNumber = computed(() => {
    const index = this.session.store.pushIndex()
    return index === null ? null : index + 1
  })

  /** the form's number of questions, when the push says */
  readonly questionTotal = computed(() => {
    const push = this.push()
    const total = push ? Number(push.questionCount) : NaN
    return isFinite(total) && total > 0 ? total : null
  })
  /** the live question is the form's last (known only when the push carries the total) */
  readonly lastQuestion = computed(() => {
    const n = this.questionNumber()
    const total = this.questionTotal()
    return n !== null && total !== null && n >= total
  })
  /**
   * The pill after an answer or time's up: "Waiting for the next question" only when there is one; after the last
   * question, that the coordinator will wrap up; when the total is not known, the coordinator, without promising more
   */
  readonly afterQuestionPill = computed(() => {
    if (this.questionTotal() === null) {
      return this.labels.learnerWaitingCoordinatorPill
    }
    return this.lastQuestion() ? this.labels.learnerLastQuestionPill : this.labels.learnerNextQuestionPill
  })

  /** the card's meta line: the type, and "Question n" (or "Question n of t") when known */
  readonly meta = computed(() => {
    const question = this.question()
    if (!question) {
      return ''
    }
    const parts = [liQuestionTypeLabel(question, this.labels)]
    const n = this.questionNumber()
    const total = this.questionTotal()
    if (n !== null) {
      parts.unshift(total !== null
        ? this.labels.questionOf.replace('{n}', String(n)).replace('{total}', String(total))
        : this.labels.learnerQuestionN.replace('{n}', String(n)))
    }
    return parts.join(' · ')
  })

  /** this learner's answer to the live push, for review */
  readonly myAnswer = computed<LiAnswerValue | null>(() => {
    const submission = this.session.submission()
    const push = this.push()
    return submission && push && submission.pushId === push.pushId && submission.status !== 'NOT_RECORDED'
      ? submission.answer : null
  })

  readonly answered = computed(() => liHasAnswered(this.push(), this.session.submission(), this.session.store.state().myAnswer))
  readonly sending = computed(() => {
    const submission = this.session.submission()
    const push = this.push()
    return !!submission && !!push && submission.pushId === push.pushId && submission.status === 'SENDING'
  })

  /** under the form: the answer did not go through (try again), or it came too late */
  readonly submitProblem = computed<string | null>(() => {
    const submission = this.session.submission()
    const push = this.push()
    if (!submission || !push || submission.pushId !== push.pushId || submission.status !== 'NOT_RECORDED') {
      return null
    }
    if (submission.reason === 'ANSWERS_STOPPED') {
      return this.labels.learnerTooLate
    }
    return SETTLED_REASONS.indexOf(submission.reason || '') >= 0 ? null : this.labels.learnerSendFailed
  })

  /** the form's button: "Waiting for connection…" while reconnecting, "Retry submit" after a failed send */
  readonly submitLabel = computed<string | null>(() => {
    if (this.holdQuestion()) {
      return this.labels.learnerWaitingConnection
    }
    const submission = this.session.submission()
    const push = this.push()
    const failed = !!submission && !!push && submission.pushId === push.pushId && submission.status === 'NOT_RECORDED'
      && SETTLED_REASONS.indexOf(submission.reason || '') < 0
    return failed ? this.labels.learnerRetrySubmit : null
  })

  /** the question text, as a list of one keyed by the question, so it is re-created (and fades in) on a new one */
  readonly shownQuestion = computed<LiPlayQuestion[]>(() => {
    const question = this.question()
    return question ? [question] : []
  })

  /** Response recorded: "Your answer · Question n" */
  readonly yourAnswerLabel = computed(() => {
    const n = this.questionNumber()
    return n === null ? this.labels.learnerYourAnswer : this.labels.learnerYourAnswerQ.replace('{n}', String(n))
  })

  /** Response recorded: the picked options (their HTML), the words or the text */
  readonly answerItems = computed<LiAnswerItem[]>(() => {
    const answer = this.myAnswer()
    const question = this.question()
    if (!answer || !question) {
      return []
    }
    if (answer.choice) {
      return answer.choice
        .map(id => question.options.find(option => option.id === id))
        .filter(option => !!option)
        .map(option => ({ html: (option as any).text || '', text: '' }))
    }
    if (answer.words) {
      return answer.words.filter(Boolean).length ? [{ html: null, text: answer.words.filter(Boolean).join(', ') }] : []
    }
    const text = (answer.text || '').trim()
    return text ? [{ html: null, text }] : []
  })

  /** G1: "Reconnecting… attempt n" */
  readonly attemptLabel = computed(() =>
    this.labels.learnerReconnectingAttempt.replace('{n}', String(Math.max(1, this.session.store.reconnectAttempt()))))

  /** the program card: "{n} participants have joined", while anyone is connected */
  readonly participantsLabel = computed(() => {
    const n = this.session.store.connected()
    if (!n) {
      return ''
    }
    return (n === 1 ? this.labels.learnerParticipantJoined : this.labels.learnerParticipantsJoined).replace('{n}', String(n))
  })

  /** results: open-ended answers, without names */
  readonly textItems = computed<LiTextAnswerItem[]>(() =>
    this.session.store.textAnswers().map(answer => ({ text: answer.text })))
  readonly results = this.session.store.results
  readonly correct = this.session.store.correct
  readonly revealed = computed(() => this.screen() === 'revealed')
  /**
   * The coordinator shows results on learners' devices, not revealed yet: the learner stays on "response recorded" /
   * "time's up" and the pill says the coordinator will reveal; the room's results (and, for a question with a correct
   * answer, the answer) come only with the coordinator's Reveal. Any question type.
   */
  readonly revealPending = computed(() => {
    const screen = this.screen()
    return (screen === 'recorded' || screen === 'times-up') && this.session.store.resultsShown()
  })
  /** the pending pill: the answer for a question with a correct answer, else the results */
  readonly revealPendingLabel = computed(() =>
    liAwaitsReveal(this.push()) ? this.labels.learnerRevealPending : this.labels.learnerResultsPending)
  /** Answer revealed: the correct options (their HTML), from ANSWER_REVEALED */
  readonly correctItems = computed<LiAnswerItem[]>(() => {
    const question = this.question()
    const ids = this.correct()
    if (!this.revealed() || !question || !ids || !ids.length) {
      return []
    }
    return ids
      .map(id => question.options.find(option => option.id === id))
      .filter(option => !!option)
      .map(option => ({ html: (option as any).text || '', text: '' }))
  })
  /** my first choice, highlighted in the bars */
  readonly highlightId = computed(() => {
    const answer = this.myAnswer()
    return answer && answer.choice && answer.choice.length ? answer.choice[0] : null
  })
  readonly clockOffset = computed(() => {
    // re-read when frames arrive (the store's state changes with each one)
    this.session.store.state()
    return this.session.clock.offsetMs
  })

  private readonly subs = new Subscription()

  /**
   * The Live Interaction was closed elsewhere (the PiP's ×, the end dismissed) while this stage still shows it: open it
   * again, so the stage offers Join instead of going blank.
   */
  private readonly reopen = effect(() => {
    const own = this.contextSignal()
    if (own && !this.session.context() && !this.dayGate()) {
      untracked(() => this.session.open(own, this.title, this.returnTo))
    }
  })

  /** the Live Interaction this stage last connected to by itself, so it connects once per Live Interaction */
  private autoJoined: LiContext | null = null

  /**
   * On the session's day the stage connects by itself (no Join click, and only where no code is asked for): the run
   * is live → the learner is in; not live → "Program coordinator has not started"; over → "The session is completed".
   * Once per Live Interaction: after Leave or a refusal the learner joins with the button.
   */
  private readonly autoJoin = effect(() => {
    const own = this.contextSignal()
    if (!own || this.askCode || this.daySignal() !== 'today' || !this.mine() || this.session.joined()
      || this.screen() !== 'started' || this.session.codeProblem() || liSameContext(this.autoJoined, own)) {
      return
    }
    this.autoJoined = own
    untracked(() => {
      this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerJoin)
      this.session.join(null)
    })
  })

  /** the PiP hides only while this stage shows the session's own Live Interaction */
  private readonly onStage = effect(() => {
    const mine = this.mine()
    untracked(() => this.session.setOnStage(mine))
  })

  constructor(
    readonly session: LiLearnerSession,
    private readonly dialog: MatDialog,
    private readonly host: ElementRef<HTMLElement>,
    private readonly telemetry: LiTelemetry,
    private readonly zoom: LiImageZoomService,
    // registers the li: Material icons the screens use
    _icons: LiIcons,
  ) { }

  ngOnInit(): void {
    if (this.context && !this.session.context() && !this.dayGate()) {
      this.session.open(this.context, this.title, this.returnTo)
    }
    // opening the stage again (side panel, Expand) shows it in full
    if (this.mine()) {
      this.session.restore()
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['sessionDay']) {
      this.daySignal.set(this.sessionDay)
    }
    if (changes['context'] || changes['title'] || changes['returnTo'] || changes['sessionDay']) {
      this.contextSignal.set(this.context)
      this.telemetry.setContext(this.context)
      if (this.context && !this.dayGate()) {
        this.session.open(this.context, this.title, this.returnTo)
      }
    }
  }

  ngOnDestroy(): void {
    this.zoom.hideHover()
    this.subs.unsubscribe()
    this.exitFullscreen()
    if (this.mine()) {
      // the run carries on in the PiP
      this.session.setOnStage(false)
    }
  }

  /** keeps the field to digits, at most 6 (a pasted "054 105" becomes 054105) */
  onCodeInput(event: Event): void {
    const input = event.target as HTMLInputElement | null
    const digits = (input && input.value ? input.value : '').replace(/\D/g, '').slice(0, LI_JOIN_CODE_LENGTH)
    if (input && input.value !== digits) {
      input.value = digits
    }
    this.code.set(digits)
  }

  join(): void {
    if (!this.canJoin() || this.dayGate()) {
      return
    }
    this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerJoin)
    this.session.join(this.askCode ? this.code() : null)
  }

  submit(answer: LiAnswerValue): void {
    const n = this.questionNumber()
    this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerSubmit, n === null ? {} : { target: liQuestionTarget(n - 1) })
    this.session.submit(answer)
  }

  rejoin(): void {
    this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerRejoin)
    this.session.rejoin()
  }

  /** Minimize: the run goes to the PiP; the learner stays on the page */
  minimize(): void {
    this.exitFullscreen()
    this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerMinimize)
    this.session.minimize()
  }

  restore(): void {
    this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerRestore)
    this.session.restore()
  }

  /** Full screen: the stage fills the screen; Esc or the button again leaves it */
  toggleFullscreen(): void {
    if (this.fullscreen()) {
      this.exitFullscreen()
      return
    }
    const el = this.host.nativeElement
    if (!this.canFullscreen || !el.requestFullscreen) {
      return
    }
    this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerFullscreen)
    el.requestFullscreen().catch(() => this.fullscreen.set(false))
  }

  /** an image in the question, the answer boxes or the bars: a bigger preview on hover (the answer form has its own) */
  @HostListener('mouseover', ['$event'])
  onImageOver(event: Event): void {
    const image = liZoomableImage(event)
    if (image) {
      this.zoom.showHover(image)
    }
  }

  @HostListener('mouseout', ['$event'])
  onImageOut(event: Event): void {
    if (liZoomableImage(event)) {
      this.zoom.hideHover()
    }
  }

  /** ...and the full view on click */
  @HostListener('click', ['$event'])
  onImageClick(event: Event): void {
    const image = liZoomableImage(event)
    if (image) {
      event.preventDefault()
      this.zoom.open(image)
    }
  }

  /** follows the browser: Esc, the button, or another element taking over */
  @HostListener('document:fullscreenchange')
  onFullscreenChange(): void {
    this.fullscreen.set(typeof document !== 'undefined' && document.fullscreenElement === this.host.nativeElement)
  }

  private exitFullscreen(): void {
    if (typeof document !== 'undefined' && document.fullscreenElement === this.host.nativeElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => undefined)
    }
  }

  /** Leave session: ask first (§3.5) */
  leave(): void {
    this.subs.add(liAskToLeave(this.dialog, this.labels).subscribe(leave => {
      this.telemetry.interact('leave-dialog', leave ? LI_TELEMETRY_ACTIONS.learnerLeave : LI_TELEMETRY_ACTIONS.learnerStay)
      if (leave) {
        this.session.leave()
      }
    }))
  }

  /** Session complete → the program */
  goBackToProgram(): void {
    this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerBackToProgram)
    this.backToProgram.emit()
  }

  /** Connection lost → home */
  goBackToHome(): void {
    this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerBackToHome)
    this.backToHome.emit()
  }

  /** the host listens to this output (rxjs 7's observed, or rxjs 6's observers) */
  listening(emitter: EventEmitter<any>): boolean {
    const subject = emitter as any
    return typeof subject.observed === 'boolean' ? subject.observed : !!(subject.observers && subject.observers.length)
  }

  /** the facilitator's avatar: up to two initials */
  initials(name: string | null | undefined): string {
    return (name || '').replace(/^(dr|mr|mrs|ms|prof)\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2)
      .map(part => part.charAt(0).toUpperCase()).join('')
  }

  trackByQuestion(_index: number, question: LiPlayQuestion): string {
    return `${question.index}|${question.questionId}`
  }

  /** leave the other joined Live Interaction and open this one */
  switchHere(): void {
    if (!this.context || this.dayGate()) {
      return
    }
    this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerSwitch)
    this.session.switchTo(this.context, this.title, this.returnTo)
  }
}

/** the images that zoom here: in the question, the answer boxes and the bars; the answer form zooms its own */
const LI_ZOOM_IMAGES = '.li-part-q-text img, .li-part-answer-text img, sb-uic-li-option-bars img'

function liZoomableImage(event: Event): HTMLImageElement | null {
  const target = event.target as HTMLElement | null
  return target && target.tagName === 'IMG' && target.matches(LI_ZOOM_IMAGES) ? target as HTMLImageElement : null
}
