import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Inject,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  OnInit,
  Optional,
  Output,
  SimpleChanges,
  computed,
  signal,
} from '@angular/core'
import { Subscription } from 'rxjs'
import { take } from 'rxjs/operators'
import {
  LiContext,
  LiOpenCoordinator,
  LiPlayQuestion,
  LiPlayView,
  LiQuestionGroupDetail,
  LiStageMessage,
  LiStageScreen,
  RtsFrame,
  RtsJoinResult,
} from '../../models/li-play.model'
import { LiClock } from '../../services/li-clock'
import { LiCurrentUser, LiPlayUser } from '../../services/li-current-user'
import { liLiveCardState, liLiveCardValues } from '../../services/li-live-card'
import { LiStageChannel } from '../../services/li-stage-channel'
import { liPlayQuestionFrom, liPlayQuestionFromPush } from '../../services/rts-adapter'
import { RtsConnection, liSocketConnectionFactory } from '../../services/rts-connection'
import { RtsSessionStore } from '../../services/rts-session.store'
import { LI_TELEMETRY_ACTIONS, LiTelemetry } from '../../services/li-telemetry'
import {
  LIVE_INTERACTION_PLAY_CONFIG,
  LI_PLAY_HOST,
  LI_RTS_CONNECTION_FACTORY,
  LiPlayConfig,
  LiPlayConfigInput,
  LiPlayHost,
  LiRtsConnectionFactory,
  resolveLiPlayConfig,
} from '../../tokens/li-play.tokens'
import { LiLiveResultsCardState } from '../../ui/li-live-results-card/li-live-results-card.component'
import { LiCoordinatorBanner, liSameContext } from '../li-coordinator/li-coordinator.component'

/** how often "00:12 ago" on the open-ended cards is refreshed while a question runs */
const LI_STAGE_TICK_MS = 1000

/** who the stage validates as: a read-only coordinator view */
const LI_STAGE_WHO = { role: 'COORDINATOR' as const, view: 'STAGE' as const }

/** the stage shows only the newest open-ended answers, so the projector page does not grow past the screen */
export const LI_STAGE_MAX_TEXT_ANSWERS = 12

/**
 * The Stage View (screens spec §2.4, frames 10–11): the projector tab. The header with the Coordinator | Stage View
 * switch and, below it at full width, one screen: Waiting (blurred QR) before launch; the QR with the join code
 * before the first question or after Display QR in Stage View; the live results card for the live question, large
 * and without names; the end screen once the run ends.
 * It is read-only: its own coordinator socket sends no requests, and it closes the socket on destroy without LEAVE.
 * It never shows names, the participant list or respondents (R3). Its only telemetry is the switch to the
 * coordinator. It listens on LiStageChannel for SHOW_QR (the QR until the next question is pushed) and SHOW_LIVE
 * (back at once).
 * The host provides LI_PLAY_HOST, and may provide LIVE_INTERACTION_PLAY_CONFIG and LI_RTS_CONNECTION_FACTORY.
 */
@Component({
  selector: 'sb-uic-li-stage',
  templateUrl: './li-stage.component.html',
  styleUrls: ['./li-stage.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [LiClock, RtsSessionStore, LiStageChannel, LiTelemetry, LiCurrentUser],
  standalone: false,
})
export class LiStageComponent implements OnInit, OnChanges, OnDestroy {
  /** which Live Interaction of which batch session */
  @Input() context: LiContext | null = null
  /**
   * Start on the QR screen (?show=qr: a tab opened from Display QR in Stage View, which the channel's SHOW_QR cannot
   * reach before the tab exists). It stays until the next question is pushed.
   */
  @Input() set showQr(value: boolean | null | undefined) {
    if (value) {
      this.enterQr()
    }
  }

  /** the switch's Coordinator side: the host focuses or opens the coordinator tab */
  @Output() openCoordinator = new EventEmitter<LiOpenCoordinator>()

  readonly config: LiPlayConfig
  readonly labels: LiPlayConfig['labels']
  readonly connection: RtsConnection

  readonly group = signal<LiQuestionGroupDetail | null>(null)
  readonly rtsCode = signal<string | null>(null)
  readonly qrUrl = signal<string | null>(null)
  /**
   * The 6-digit code learners type, from validate (given to coordinators once the session is launched). Never the
   * room key or validate path that rtsCode holds in pass mode: those are not for people to read.
   */
  readonly joinCode = signal<string | null>(null)
  /** the join code could not be read */
  readonly setupFailed = signal(false)
  /** Display QR in Stage View: the QR shows until a new question is pushed */
  readonly qrMode = signal(false)
  /** reconnecting to read a question the server did not send the stage; no "Connecting" banner meanwhile */
  readonly resyncing = signal(false)
  private readonly tick = signal(0)

  readonly questions = computed<LiPlayQuestion[]>(() => {
    const group = this.group()
    return (group && Array.isArray(group.questions) ? group.questions : []).map((question, index) => liPlayQuestionFrom(question, index))
  })

  readonly questionCount = computed(() => {
    const group = this.group()
    if (!group) {
      return null
    }
    if (typeof group.questionCount === 'number') {
      return group.questionCount
    }
    return group.questions ? group.questions.length : null
  })

  /** the live question: the form's, by its position; else what the push carries */
  readonly liveQuestion = computed<LiPlayQuestion | null>(() => {
    const push = this.store.push()
    if (!push) {
      return null
    }
    const index = this.store.pushIndex()
    const question = index === null ? undefined : this.questions()[index]
    return question || liPlayQuestionFromPush(push)
  })

  readonly screen = computed<LiStageScreen>(() => {
    const status = this.store.status()
    if (status === 'ENDED') {
      return 'end'
    }
    if (status === 'LIVE' || status === 'PAUSED') {
      return this.qrMode() || !this.store.push() ? 'qr' : 'live'
    }
    return 'waiting'
  })

  /** the live results card for the live question, as the deck builds it, without names (R3) */
  readonly card = computed<LiLiveResultsCardState | null>(() => {
    this.tick()
    if (!this.store.push()) {
      return null
    }
    const values = liLiveCardValues(this.store)
    values.textAnswers = values.textAnswers.slice(0, LI_STAGE_MAX_TEXT_ANSWERS)
    return liLiveCardState(this.liveQuestion(), values, {
      labels: this.labels,
      endingSoonSec: this.config.endingSoonSec,
      clockOffset: this.clock.offsetMs,
      now: this.clock.now(),
      showNames: false,
    })
  })

  /** "Waiting for the coordinator to launch" only once the room says WAITING; nothing while there is no status yet */
  readonly waitingCaption = computed(() => this.store.status() === 'WAITING' ? this.labels.stageWaitingToLaunch : null)

  /** "N joined" on the QR screen */
  readonly joinedText = computed(() => this.labels.stageJoined.replace('{n}', String(this.store.connected())))

  /** the questions this tab saw run, the last live one included */
  readonly questionsRun = computed(() => {
    const ids: string[] = this.store.pushes().map(summary => summary.pushId)
    const push = this.store.push()
    if (push) {
      ids.push(push.pushId)
    }
    return ids.filter((id, at) => ids.indexOf(id) === at).length
  })

  readonly questionsRunText = computed(() => {
    const count = this.questionsRun()
    return (count === 1 ? this.labels.stageQuestionRun : this.labels.stageQuestionsRun).replace('{n}', String(count))
  })

  /** a tab opened after the run ended saw nothing: no "0 questions run" */
  readonly hasStats = computed(() => this.questionsRun() > 0 || this.store.participants().length > 0)

  /** the roster's size: everyone who joined, left or not */
  readonly learnersJoinedText = computed(() => {
    const count = this.store.participants().length
    return (count === 1 ? this.labels.stageLearnerJoined : this.labels.stageLearnersJoined).replace('{n}', String(count))
  })

  readonly banner = computed<LiCoordinatorBanner | null>(() => {
    if (this.setupFailed() || this.store.connectionProblem() === 'UNREACHABLE') {
      return { tone: 'error', text: this.labels.unreachable, action: this.labels.retry }
    }
    if (this.store.connectionProblem() === 'FULL') {
      return { tone: 'error', text: this.labels.sessionFull, action: null }
    }
    if (this.store.connection() === 'reconnecting' && !this.resyncing()) {
      return { tone: 'warn', text: this.labels.reconnecting, action: null }
    }
    if (this.store.connection() === 'connecting' && !this.resyncing()) {
      return { tone: 'info', text: this.labels.connecting, action: null }
    }
    return null
  })

  private started = false
  private destroyed = false
  private readonly subs = new Subscription()
  /** the work for the current context; dropped when the context changes */
  private runSubs = new Subscription()
  private tickTimer: any = null
  /**
   * The push that was live when the QR was asked for; a different one returns to Live. undefined: the room's state
   * has not arrived yet, so the first state sets it.
   */
  private qrBaseline: string | null | undefined = undefined
  /** the code was read again once the room went live (a stage opened before Launch gets none); once per run */
  private codeReread = false
  /** what the stage already reconnected for (a pushId, or the push a next question closed): each once */
  private resyncedFor = new Set<string>()
  /** connection states seen since the resync began: the first is the resync itself, a second means it failed */
  private resyncStates = 0

  constructor(
    readonly store: RtsSessionStore,
    private readonly clock: LiClock,
    private readonly stageChannel: LiStageChannel,
    private readonly zone: NgZone,
    private readonly telemetry: LiTelemetry,
    private readonly user: LiCurrentUser,
    @Inject(LI_PLAY_HOST) private readonly host: LiPlayHost,
    @Optional() @Inject(LIVE_INTERACTION_PLAY_CONFIG) configInput: LiPlayConfigInput | null,
    @Optional() @Inject(LI_RTS_CONNECTION_FACTORY) connectionFactory: LiRtsConnectionFactory | null,
  ) {
    this.config = resolveLiPlayConfig(configInput)
    this.labels = this.config.labels
    // the server names questions by their stored id: the form says where each one is
    this.store.bindQuestionIds(() => this.questions().map(question => question.questionId))
    // the stage's socket: a read-only COORDINATOR view (view=STAGE), as the signed-in user
    this.connection = (connectionFactory || liSocketConnectionFactory)({
      host, config: this.config, role: 'COORDINATOR', view: 'STAGE', user: () => this.user.get(),
    })
    this.store.attach(this.connection)
    // after the store's own subscription, so the state already has the frame
    this.subs.add(this.connection.events$.subscribe(frame => {
      this.followQuestion(frame)
      this.followPush()
      this.followCode()
    }))
    // a resync that fails shows the usual banners again
    this.subs.add(this.connection.state$.subscribe(state => {
      if (!this.resyncing()) {
        return
      }
      if (state === 'closed' || ((state === 'connecting' || state === 'reconnecting') && ++this.resyncStates > 1)) {
        this.resyncing.set(false)
      }
    }))
    this.subs.add(this.stageChannel.messages$.subscribe(message => this.onStageMessage(message)))
  }

  ngOnChanges(changes: SimpleChanges): void {
    const change = changes['context']
    if (!change) {
      return
    }
    if (this.started && !change.firstChange && !liSameContext(change.previousValue, change.currentValue)) {
      this.resetRun()
    }
    this.start()
  }

  ngOnInit(): void {
    this.start()
    // outside Angular, so the page counts as stable (tests, whenStable) between ticks
    this.zone.runOutsideAngular(() => {
      this.tickTimer = setInterval(() => {
        if (this.store.push() && this.store.isRunning()) {
          this.zone.run(() => this.tick.update(value => value + 1))
        }
      }, LI_STAGE_TICK_MS)
    })
  }

  /** the stage sends nothing, LEAVE included: it only closes its socket */
  ngOnDestroy(): void {
    this.destroyed = true
    if (this.tickTimer) {
      clearInterval(this.tickTimer)
      this.tickTimer = null
    }
    this.subs.unsubscribe()
    this.runSubs.unsubscribe()
    this.connection.close()
    this.store.detach()
    this.stageChannel.close()
  }

  /** the signed-in user (utils-v2 ConfigurationsService), read when asked; null without a profile. Not shown yet */
  currentUser(): LiPlayUser | null {
    return this.user.get()
  }

  onViewChange(view: LiPlayView): void {
    if (view === 'coordinator') {
      this.telemetry.interact('header', LI_TELEMETRY_ACTIONS.viewCoordinator)
      this.openCoordinator.emit({ rtsCode: this.rtsCode() })
    }
  }

  /** Retry after "Can't reach live service" */
  retry(): void {
    if (this.setupFailed() || !this.rtsCode()) {
      this.setupFailed.set(false)
      this.started = false
      this.start()
      return
    }
    this.resyncing.set(false)
    this.connection.retry()
  }

  private start(): void {
    const context = this.context
    if (this.started || this.destroyed || !context) {
      return
    }
    this.started = true
    this.telemetry.setContext(context)
    if (!this.group()) {
      this.runSubs.add(this.host.getQuestionGroup(context.programId, context.groupId).pipe(take(1)).subscribe({
        next: group => this.group.set(group || null),
        error: () => this.group.set(null),
      }))
    }
    this.runSubs.add(this.host.getRtsCode(context).pipe(take(1)).subscribe({
      next: code => code ? this.onRtsCode(code) : this.setupFailed.set(true),
      error: () => this.setupFailed.set(true),
    }))
  }

  private onRtsCode(code: string): void {
    if (this.destroyed) {
      return
    }
    this.rtsCode.set(code)
    this.stageChannel.open(code)
    if (this.config.socketMode === 'query') {
      this.loadQr(code)
      this.connection.connect(code)
      return
    }
    // the stage's own validate (JOIN, STAGE): its pass opens the socket, and it carries the join code and QR
    this.runSubs.add(this.host.join(code, LI_STAGE_WHO).pipe(take(1)).subscribe({
      next: (join: RtsJoinResult) => {
        if (this.destroyed || this.rtsCode() !== code) {
          return
        }
        this.readCode(join)
        this.connection.connect(code, join && join.pass ? join : null)
      },
      // the socket's own validate retries, or ends the run when it is over
      error: () => {
        if (!this.destroyed && this.rtsCode() === code) {
          this.connection.connect(code)
        }
      },
    }))
  }

  /** the join code and QR from a validate; a result without a code (not launched yet) changes nothing */
  private readCode(join: RtsJoinResult | null): void {
    if (!join || !join.rtsCode) {
      return
    }
    this.joinCode.set(join.rtsCode)
    if (join.qrImage) {
      this.qrUrl.set(join.qrImage)
    } else {
      this.loadQr(join.rtsCode)
    }
  }

  private loadQr(code: string): void {
    this.runSubs.add(this.host.getQrImageUrl(code).pipe(take(1)).subscribe({
      next: url => this.qrUrl.set(url || null),
      error: () => this.qrUrl.set(null),
    }))
  }

  /** opened before Launch, the stage has no code: read it once the room is live (its pass is left unused) */
  private followCode(): void {
    const code = this.rtsCode()
    if (this.codeReread || this.joinCode() || !code || this.config.socketMode === 'query' || !this.store.isRunning()) {
      return
    }
    this.codeReread = true
    this.runSubs.add(this.host.join(code, LI_STAGE_WHO).pipe(take(1)).subscribe({
      next: (join: RtsJoinResult) => {
        if (!this.destroyed && this.rtsCode() === code) {
          this.readCode(join)
        }
      },
      error: () => undefined,
    }))
  }

  /** another room: close this one, clear what belongs to it, and start again */
  private resetRun(): void {
    this.runSubs.unsubscribe()
    this.runSubs = new Subscription()
    this.connection.close()
    this.stageChannel.close()
    this.group.set(null)
    this.rtsCode.set(null)
    this.qrUrl.set(null)
    this.joinCode.set(null)
    this.codeReread = false
    this.resyncing.set(false)
    this.resyncedFor = new Set<string>()
    this.setupFailed.set(false)
    this.store.reset()
    this.telemetry.setContext(null)
    this.qrMode.set(false)
    this.qrBaseline = undefined
    this.started = false
  }

  private onStageMessage(message: LiStageMessage): void {
    const code = this.rtsCode()
    if (code && message.rtsCode && message.rtsCode !== code) {
      return
    }
    if (message.type === 'SHOW_QR') {
      this.enterQr()
    } else if (message.type === 'SHOW_LIVE') {
      this.qrMode.set(false)
      this.qrBaseline = undefined
    }
  }

  /** the QR until a question other than the one live now is pushed */
  private enterQr(): void {
    this.qrMode.set(true)
    const push = this.store.push()
    this.qrBaseline = this.store.status() === null ? undefined : push ? push.pushId : null
  }

  /**
   * The server sends QUESTION_PUSHED to learners only, and the stage is a coordinator socket: it hears of a new
   * question from SESSION_STATE alone, sent on each connect. So when a frame shows the room moved on (the last
   * question closed for the next one, or numbers for a push it does not have), the stage reconnects once for it.
   */
  private followQuestion(frame: RtsFrame): void {
    if (frame.event === 'SESSION_STATE') {
      this.resyncing.set(false)
      return
    }
    const status = this.store.status()
    if (this.destroyed || this.resyncing() || frame.status === 'ERROR' || status === null || status === 'ENDED') {
      return
    }
    const data = frame.data || {}
    const pushId = typeof data.pushId === 'string' && data.pushId ? data.pushId : null
    const push = this.store.push()
    let reason: string | null = null
    if (frame.event === 'ANSWERS_STOPPED' && data.reason === 'NEXT_QUESTION') {
      reason = `next:${pushId || (push ? push.pushId : '')}`
    } else if (pushId && (!push || push.pushId !== pushId) && !this.store.pushes().some(done => done.pushId === pushId)) {
      reason = pushId
    }
    if (!reason || this.resyncedFor.has(reason)) {
      return
    }
    this.resyncedFor.add(reason)
    this.resyncStates = 0
    this.resyncing.set(true)
    this.connection.retry()
  }

  /** after every frame: a new push ends Display QR */
  private followPush(): void {
    if (!this.qrMode()) {
      return
    }
    const push = this.store.push()
    const pushId = push ? push.pushId : null
    if (this.qrBaseline === undefined) {
      if (this.store.status() !== null) {
        this.qrBaseline = pushId
      }
      return
    }
    if (pushId !== null && pushId !== this.qrBaseline) {
      this.qrMode.set(false)
      this.qrBaseline = undefined
    }
  }
}
