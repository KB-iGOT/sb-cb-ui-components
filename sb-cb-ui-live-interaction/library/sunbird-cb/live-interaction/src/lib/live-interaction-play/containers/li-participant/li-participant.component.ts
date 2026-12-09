import {
  ChangeDetectionStrategy,
  Component,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  SimpleChanges,
  computed,
  effect,
  signal,
  untracked,
} from '@angular/core'
import { MatDialog } from '@angular/material/dialog'
import { Subscription } from 'rxjs'
import { LiAnswerValue, LiLearnerScreen } from '../../models/li-learner.model'
import { LiContext, LiTextAnswerItem } from '../../models/li-play.model'
import { liHasAnswered } from '../../services/li-learner-screen'
import { LiLearnerSession } from '../../services/li-learner-session'
import { LI_TELEMETRY_ACTIONS, LiTelemetry, liQuestionTarget } from '../../services/li-telemetry'
import { liQuestionTypeLabel } from '../../ui/li-question-list/li-question-list.component'
import { liAskToLeave } from '../../ui/li-leave-dialog/li-leave-dialog.component'
import { liSameContext } from '../li-coordinator/li-coordinator.component'

/** the coordinator's join code: 6 digits */
export const LI_JOIN_CODE_LENGTH = 6

/** the NOT_RECORDED reasons that are not a failure to retry: the answer is on record, or answers are closed */
const SETTLED_REASONS = ['ALREADY_ANSWERED', 'ANSWERS_STOPPED']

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
  /** the form's (resource's) title, for the PiP */
  @Input() title = ''
  /** handed back on the PiP's Expand, e.g. the player URL at this resource */
  @Input() returnTo: any = null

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

  /** the session holds this stage's Live Interaction (not another one the learner is joined to) */
  readonly mine = computed(() => {
    const own = this.contextSignal()
    return !!own && liSameContext(this.session.context(), own)
  })
  /** another Live Interaction is joined: the stage asks before switching */
  readonly busy = computed(() => !!this.contextSignal() && !this.mine() && this.session.joined())

  readonly screen = computed<LiLearnerScreen>(() => this.mine() ? this.session.screen() : 'idle')
  /** minimized to the PiP: the stage shows a strip with Restore */
  readonly minimized = computed(() => this.mine() && this.session.minimized())
  /**
   * Minimize is offered while there is a run to follow in the PiP; not once it has ended (the PiP would only say
   * "Session ended" and close itself)
   */
  readonly canMinimize = computed(() => this.mine() && this.session.pipView() !== null && this.screen() !== 'ended')
  readonly question = this.session.question
  readonly push = this.session.store.push
  readonly paused = this.session.paused
  readonly joined = this.session.joined

  /** 1-based number of the live question, when the push says which it is */
  readonly questionNumber = computed(() => {
    const index = this.session.store.pushIndex()
    return index === null ? null : index + 1
  })

  /** the card's meta line: the type, and "Question n" when known */
  readonly meta = computed(() => {
    const question = this.question()
    if (!question) {
      return ''
    }
    const parts = [liQuestionTypeLabel(question, this.labels)]
    const n = this.questionNumber()
    if (n !== null) {
      parts.unshift(this.labels.learnerQuestionN.replace('{n}', String(n)))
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

  readonly timesUpTitle = computed(() => {
    const n = this.questionNumber()
    return n === null ? this.labels.learnerTimesUp : this.labels.learnerTimesUpTitle.replace('{n}', String(n))
  })

  /** results: open-ended answers without names (R3) */
  readonly textItems = computed<LiTextAnswerItem[]>(() =>
    this.session.store.textAnswers().map(answer => ({ text: answer.text })))
  readonly results = this.session.store.results
  readonly correct = this.session.store.correct
  readonly revealed = computed(() => this.screen() === 'revealed')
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
    if (own && !this.session.context()) {
      untracked(() => this.session.open(own, this.title, this.returnTo))
    }
  })

  /** the PiP hides only while this stage shows the session's own Live Interaction */
  private readonly onStage = effect(() => {
    const mine = this.mine()
    untracked(() => this.session.setOnStage(mine))
  })

  constructor(
    readonly session: LiLearnerSession,
    private readonly dialog: MatDialog,
    private readonly telemetry: LiTelemetry,
  ) { }

  ngOnInit(): void {
    if (this.context && !this.session.context()) {
      this.session.open(this.context, this.title, this.returnTo)
    }
    // opening the stage again (side panel, Expand) shows it in full
    if (this.mine()) {
      this.session.restore()
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['context'] || changes['title'] || changes['returnTo']) {
      this.contextSignal.set(this.context)
      this.telemetry.setContext(this.context)
      if (this.context) {
        this.session.open(this.context, this.title, this.returnTo)
      }
    }
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe()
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
    if (!this.canJoin()) {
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
    this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerMinimize)
    this.session.minimize()
  }

  restore(): void {
    this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerRestore)
    this.session.restore()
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

  /** leave the other joined Live Interaction and open this one */
  switchHere(): void {
    if (!this.context) {
      return
    }
    this.telemetry.interact('learner', LI_TELEMETRY_ACTIONS.learnerSwitch)
    this.session.switchTo(this.context, this.title, this.returnTo)
  }
}
