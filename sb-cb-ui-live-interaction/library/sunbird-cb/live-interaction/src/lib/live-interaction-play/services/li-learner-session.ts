import { Inject, Injectable, Injector, OnDestroy, Optional, computed, signal } from '@angular/core'
import { MatSnackBar } from '@angular/material/snack-bar'
import { Observable, Subject, Subscription, throwError } from 'rxjs'
import { catchError, take } from 'rxjs/operators'
import {
  LI_LEARNER_HOST,
  LiAnswerValue,
  LiExpandRequest,
  LiJoinCodeProblem,
  LiJoinProblem,
  LiLearnerHost,
  LiOpenResult,
  LiSubmission,
} from '../models/li-learner.model'
import { LiContext, LiRunStatus } from '../models/li-play.model'
import {
  LIVE_INTERACTION_PLAY_CONFIG,
  LI_RTS_CONNECTION_FACTORY,
  LiPlayConfig,
  LiPlayConfigInput,
  LiRtsConnectionFactory,
  resolveLiPlayConfig,
} from '../tokens/li-play.tokens'
import { liSameContext } from '../containers/li-coordinator/li-coordinator.component'
import { LiClock } from './li-clock'
import { LiCurrentUser } from './li-current-user'
import {
  liAnswerValid,
  LiJoinRefusal,
  liCanAnswer,
  liJoinRefusal,
  liLearnerScreen,
  liPipView,
  liSubmissionResult,
  liSubmitAnswerBody,
} from './li-learner-screen'
import { liPlayQuestionFromPush } from './rts-adapter'
import { RtsConnection, RtsRequestError, liSocketConnectionFactory } from './rts-connection'
import { RtsSessionStore } from './rts-session.store'
import { liValidateErrorMessage } from './li-validate'

const RUN_STATUSES: LiRunStatus[] = ['WAITING', 'LIVE', 'PAUSED', 'ENDED']

/** the screens of a learner still in the live room */
const UNLOAD_WARN_SCREENS: string[] = [
  'connecting', 'not-started', 'waiting', 'question', 'recorded', 'results', 'revealed', 'times-up', 'reconnecting',
]

/**
 * The learner's one Live Interaction connection (LEARNER_OFFLINE_SESSION_SPEC.md §5.2). Provided once at the portal's
 * root, so it outlives the player route: the stage (sb-uic-li-participant) and the PiP (sb-uic-li-pip) read it; neither
 * owns the socket. One Live Interaction at a time.
 *
 * Before Join it asks the host for the run's status (B10) every statusPollMs; Join gets the join code, opens the socket
 * and follows it in its own RtsSessionStore. The learner's answers are kept here, so "Response recorded" survives a
 * reconnect even though the server's myAnswer is only {status} (B11).
 */
@Injectable()
export class LiLearnerSession implements OnDestroy {
  readonly config: LiPlayConfig
  readonly clock = new LiClock()
  readonly store = new RtsSessionStore(this.clock)

  private readonly contextSignal = signal<LiContext | null>(null)
  private readonly titleSignal = signal('')
  private readonly joinedSignal = signal(false)
  private readonly onStageSignal = signal(false)
  private readonly minimizedSignal = signal(false)
  private readonly preStatusSignal = signal<LiRunStatus | null>(null)
  private readonly joinProblemSignal = signal<LiJoinProblem | null>(null)
  private readonly codeProblemSignal = signal<LiJoinCodeProblem | null>(null)
  private readonly submissionSignal = signal<LiSubmission | null>(null)
  private readonly expandSubject = new Subject<LiExpandRequest>()
  /** where Expand goes back to, as the host gave it */
  private returnTo: any = null

  /** the open Live Interaction, null when none */
  readonly context = this.contextSignal.asReadonly()
  /** the form's title, for the PiP header */
  readonly title = this.titleSignal.asReadonly()
  readonly joined = this.joinedSignal.asReadonly()
  /** the stage is on screen (the PiP hides, unless minimized) */
  readonly onStage = this.onStageSignal.asReadonly()
  /** the learner minimized the stage: the PiP shows even on the player */
  readonly minimized = this.minimizedSignal.asReadonly()
  /** the status lookup's answer before Join (B10) */
  readonly preStatus = this.preStatusSignal.asReadonly()
  readonly joinProblem = this.joinProblemSignal.asReadonly()
  /** the last Join's code was refused (wrong code, or too many tries); cleared by the next Join */
  readonly codeProblem = this.codeProblemSignal.asReadonly()
  /** this learner's answer to the live (or last) push */
  readonly submission = this.submissionSignal.asReadonly()
  /** the host can tell the status before Join */
  readonly statusLookup: boolean

  /** the live push as a question, without the answer key */
  readonly question = computed(() => {
    const push = this.store.push()
    return push ? liPlayQuestionFromPush(push) : null
  })
  readonly screen = computed(() => liLearnerScreen({
    open: !!this.contextSignal(),
    joined: this.joinedSignal(),
    statusLookup: this.statusLookup,
    preStatus: this.preStatusSignal(),
    joinProblem: this.joinProblemSignal(),
    state: this.store.state(),
    submission: this.submissionSignal(),
  }))
  /** the coordinator dropped: the banner shows and the form is off */
  readonly paused = computed(() => this.joinedSignal() && this.store.status() === 'PAUSED')
  readonly canAnswer = computed(() => {
    const push = this.store.push()
    return liCanAnswer(this.screen(), this.store.status(), this.submissionSignal(), push ? push.pushId : null)
  })
  /**
   * Before Join only a status lookup knows the run is live; without one (the learner portal calls nothing before Join)
   * an opened, not joined Live Interaction has no PiP, so leaving its page shows nothing until the learner joins.
   */
  readonly pipView = computed(() => this.joinedSignal() || this.statusLookup
    ? liPipView(this.screen(), this.joinedSignal()) : null)
  /** the PiP shows: a Live Interaction is open, it has something to say, and its stage is off screen or minimized */
  readonly pipVisible = computed(() => !!this.contextSignal() && this.pipView() !== null
    && (!this.onStageSignal() || this.minimizedSignal()))

  /**
   * The learner is in a live room: refresh or closing the tab would drop them, so the host warns (beforeunload).
   * Not after the end, nor when the connection is lost, refused or full.
   */
  readonly warnOnUnload = computed(() => this.joinedSignal()
    && UNLOAD_WARN_SCREENS.indexOf(this.screen()) >= 0)

  /** Expand: the host navigates back to the player at this Live Interaction (returnTo, or a route of its own) */
  readonly expand$: Observable<LiExpandRequest> = this.expandSubject.asObservable()

  private readonly host: LiLearnerHost
  /** the signed-in user, for query mode's socket URL */
  private readonly user: LiCurrentUser | null
  private readonly connectionFactory: LiRtsConnectionFactory
  private connection: RtsConnection | null = null
  private pollTimer: any = null
  private statusSub: Subscription | null = null
  private codeSub: Subscription | null = null
  /** the 6-digit code the learner joined with; sent with every JOIN of this run (reconnects too) */
  private joinCode = ''
  private readonly injector: Injector | null

  constructor(
    @Inject(LI_LEARNER_HOST) host: LiLearnerHost,
    @Optional() @Inject(LIVE_INTERACTION_PLAY_CONFIG) configInput: LiPlayConfigInput | null,
    @Optional() @Inject(LI_RTS_CONNECTION_FACTORY) connectionFactory: LiRtsConnectionFactory | null,
    @Optional() injector?: Injector | null,
  ) {
    this.user = injector ? new LiCurrentUser(injector) : null
    this.injector = injector || null
    this.host = host
    this.config = resolveLiPlayConfig(configInput)
    this.connectionFactory = connectionFactory || liSocketConnectionFactory
    this.statusLookup = !!host && typeof host.getStatus === 'function'
  }

  /**
   * Open a Live Interaction on the stage. The same one again changes nothing; another one replaces it unless the
   * learner is joined to the current one ('busy': the stage asks first, then calls switchTo). returnTo is anything
   * the host wants back on Expand, e.g. the player URL at this resource.
   */
  open(ctx: LiContext, title = '', returnTo: any = null): LiOpenResult {
    const current = this.contextSignal()
    if (current && liSameContext(current, ctx)) {
      if (title) {
        this.titleSignal.set(title)
      }
      if (returnTo !== null && returnTo !== undefined) {
        this.returnTo = returnTo
      }
      return 'same'
    }
    if (current && this.joinedSignal()) {
      return 'busy'
    }
    this.reset()
    this.contextSignal.set(ctx)
    this.titleSignal.set(title)
    this.returnTo = returnTo === undefined ? null : returnTo
    this.startPolling()
    return 'opened'
  }

  /** leave the joined one, then open this one (after the learner confirmed) */
  switchTo(ctx: LiContext, title = '', returnTo: any = null): void {
    this.leave(true)
    this.open(ctx, title, returnTo)
  }

  /**
   * Join: the join code, then the socket. The stage shows connecting until SESSION_STATE. rtsCode is the coordinator's
   * 6-digit code (config.learnerJoinCode), sent with JOIN; a wrong one brings the learner back to Started with
   * codeProblem set.
   */
  join(rtsCode?: string | null): void {
    const ctx = this.contextSignal()
    if (!ctx || this.joinedSignal()) {
      return
    }
    this.joinCode = (rtsCode || '').trim()
    this.stopPolling()
    this.joinedSignal.set(true)
    this.joinProblemSignal.set(null)
    this.codeProblemSignal.set(null)
    this.connectWithCode(ctx)
  }

  /**
   * Send the answer to the live question. Resolves with what the server said; a second submit for the same push, or
   * one the form would not allow, resolves with what is on record without sending.
   */
  submit(answer: LiAnswerValue): Promise<LiSubmission | null> {
    const push = this.store.push()
    const question = this.question()
    if (!push || !this.connection || !this.canAnswer() || !liAnswerValid(question, answer)) {
      return Promise.resolve(this.submissionSignal())
    }
    const sending: LiSubmission = { pushId: push.pushId, status: 'SENDING', answer }
    this.submissionSignal.set(sending)
    return this.connection.request('SUBMIT_ANSWER', liSubmitAnswerBody(push, answer)).then(
      frame => this.settle(sending, liSubmissionResult(frame)),
      (error: RtsRequestError) => this.settle(sending, { status: 'NOT_RECORDED', reason: error && error.code ? error.code : 'ERROR' }),
    )
  }

  /**
   * Leave (confirmed): LEAVE, close the socket. The stage goes back to Started → Join; forget (the PiP's ×, logout)
   * also closes the Live Interaction, so the PiP goes away.
   */
  leave(forget = false): void {
    this.dropConnection(true)
    this.joinedSignal.set(false)
    this.submissionSignal.set(null)
    this.joinProblemSignal.set(null)
    if (forget) {
      this.reset()
      return
    }
    if (this.contextSignal()) {
      this.startPolling()
    }
  }

  /**
   * The page is going (pagehide: the learner confirmed leaving, logged out, or closed the tab): send LEAVE while the
   * socket is still there. Best effort; a LEAVE that does not get out counts as a drop, which the server accepts.
   */
  leaveOnUnload(): void {
    if (this.joinedSignal() && this.connection) {
      this.leave()
    }
  }

  /** Rejoin after "Connection lost" */
  rejoin(): void {
    const ctx = this.contextSignal()
    if (!ctx || !this.joinedSignal()) {
      return
    }
    this.joinProblemSignal.set(null)
    if (this.connection) {
      this.connection.retry()
    } else {
      this.connectWithCode(ctx)
    }
  }

  /** the stage is on screen (true) or gone (false); the PiP hides while it is */
  setOnStage(onStage: boolean): void {
    this.onStageSignal.set(onStage)
  }

  /** the stage's Minimize: the run goes to the PiP while the learner stays on the page */
  minimize(): void {
    if (this.contextSignal()) {
      this.minimizedSignal.set(true)
    }
  }

  /** back to the full stage (the stage's Restore, or a stage opened again) */
  restore(): void {
    this.minimizedSignal.set(false)
  }

  /**
   * The PiP's Expand: back to the full stage. On the player (stage on screen, minimized) that is all; elsewhere the
   * host also navigates back (expand$).
   */
  expand(): void {
    const ctx = this.contextSignal()
    this.minimizedSignal.set(false)
    if (ctx) {
      this.expandSubject.next({ context: ctx, returnTo: this.returnTo })
    }
  }

  /** the ended run has been shown long enough: close it, so the PiP goes away */
  dismiss(): void {
    this.reset()
  }

  ngOnDestroy(): void {
    this.reset()
    this.store.ngOnDestroy()
    this.expandSubject.complete()
  }

  private settle(sending: LiSubmission, result: { status: 'RECORDED' | 'NOT_RECORDED', reason?: string }): LiSubmission | null {
    const settled: LiSubmission = { ...sending, ...result }
    // a newer push may have arrived meanwhile: only the answer to this push is updated
    const current = this.submissionSignal()
    if (current && current.pushId === sending.pushId) {
      this.submissionSignal.set(settled)
    }
    return settled
  }

  private connectWithCode(ctx: LiContext): void {
    this.cancelCode()
    let settled = false
    const sub = this.host.getRtsCode(ctx).pipe(take(1)).subscribe({
      next: code => {
        settled = true
        this.codeSub = null
        if (!liSameContext(this.contextSignal(), ctx) || !this.joinedSignal()) {
          return
        }
        this.openConnection(code)
      },
      error: () => {
        settled = true
        this.codeSub = null
        this.joinProblemSignal.set('UNREACHABLE')
      },
    })
    // a host that answers synchronously has settled already: keep only a pending lookup
    if (!settled) {
      this.codeSub = sub
    }
  }

  private openConnection(code: string): void {
    this.dropConnection(false)
    this.store.reset()
    // a refused join is final, not a reason to reconnect: not enrolled; not started yet or over (back to the status)
    const host = {
      join: (rtsCode: string, options?: any) => this.host.join(rtsCode, this.withJoinCode(options)).pipe(catchError(error => {
        const refusal = liJoinRefusal(error)
        if (refusal) {
          // closed first, so the connection does not schedule a reconnect for this error
          if (this.connection) {
            this.connection.close()
          }
          this.onJoinRefused(refusal)
          this.showMessage(liValidateErrorMessage(error))
        }
        return throwError(error)
      })),
    }
    // a learner's socket: PARTICIPANT, as the signed-in user (query mode puts both in the URL)
    const connection = this.connectionFactory({
      host, config: this.config, role: 'PARTICIPANT', user: () => this.user ? this.user.get() : null,
    })
    this.connection = connection
    this.store.attach(connection)
    connection.connect(code)
  }

  /** the join options with this run's code, when the learner gave one */
  private withJoinCode(options?: any): any {
    return this.joinCode ? { ...(options || {}), rtsCode: this.joinCode } : options
  }

  /**
   * validate said no: not enrolled stays on screen; a wrong code (or too many tries) goes back to Started to enter it
   * again; not live / over goes back to the status before Join
   */
  private onJoinRefused(refusal: LiJoinRefusal): void {
    if (refusal === 'NOT_ENROLLED') {
      this.joinProblemSignal.set('NOT_ENROLLED')
      return
    }
    this.dropConnection(false)
    this.joinedSignal.set(false)
    if (refusal === 'INVALID_CODE' || refusal === 'TOO_MANY') {
      this.codeProblemSignal.set(refusal)
      this.preStatusSignal.set('LIVE')
      this.startPolling()
      return
    }
    if (refusal === 'NOT_LIVE' && !this.statusLookup) {
      // no lookup to wait on: back to Started (the code field), saying it has not started yet
      this.codeProblemSignal.set('NOT_LIVE')
      return
    }
    this.preStatusSignal.set(refusal === 'ENDED' ? 'ENDED' : 'WAITING')
    if (refusal === 'NOT_LIVE') {
      this.startPolling()
    }
  }

  /** connect's message (e.g. "This live interaction ended on …") in a snackbar, when there is one */
  private showMessage(message: string): void {
    const snackBar = message && this.injector ? this.injector.get(MatSnackBar, null) : null
    if (snackBar) {
      snackBar.open(message, undefined, { duration: 4000 })
    }
  }

  private dropConnection(sendLeave: boolean): void {
    this.cancelCode()
    const connection = this.connection
    this.connection = null
    if (connection) {
      this.store.detach()
      if (sendLeave) {
        connection.leave()
      } else {
        connection.close()
      }
    }
    this.store.reset()
  }

  private startPolling(): void {
    this.stopPolling()
    if (!this.statusLookup) {
      return
    }
    // the timer first: a lookup that answers ENDED at once must be able to stop it
    this.pollTimer = setInterval(() => this.lookUpStatus(), this.config.statusPollMs)
    this.lookUpStatus()
  }

  private lookUpStatus(): void {
    const ctx = this.contextSignal()
    if (!ctx || this.joinedSignal() || !this.host.getStatus || this.statusSub) {
      return
    }
    let settled = false
    const sub = this.host.getStatus(ctx).pipe(take(1)).subscribe({
      next: status => {
        settled = true
        this.statusSub = null
        if (liSameContext(this.contextSignal(), ctx) && !this.joinedSignal() && RUN_STATUSES.indexOf(status) >= 0) {
          this.preStatusSignal.set(status)
          if (status === 'ENDED') {
            // nothing more will change
            this.stopPolling()
          }
        }
      },
      // not enrolled is final (as on Join); any other failed lookup keeps the last answer and the next poll tries again
      error: error => {
        settled = true
        this.statusSub = null
        if (liJoinRefusal(error) === 'NOT_ENROLLED' && liSameContext(this.contextSignal(), ctx) && !this.joinedSignal()) {
          this.joinProblemSignal.set('NOT_ENROLLED')
          this.stopPolling()
        }
      },
    })
    // only a lookup still under way blocks the next poll
    if (!settled) {
      this.statusSub = sub
    }
  }

  private stopPolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer)
      this.pollTimer = null
    }
    if (this.statusSub) {
      this.statusSub.unsubscribe()
      this.statusSub = null
    }
  }

  private cancelCode(): void {
    if (this.codeSub) {
      this.codeSub.unsubscribe()
      this.codeSub = null
    }
  }

  /** nothing open: no socket, no polling, no answers */
  private reset(): void {
    this.stopPolling()
    this.dropConnection(this.joinedSignal())
    this.contextSignal.set(null)
    this.titleSignal.set('')
    this.returnTo = null
    this.minimizedSignal.set(false)
    this.joinedSignal.set(false)
    this.preStatusSignal.set(null)
    this.joinProblemSignal.set(null)
    this.codeProblemSignal.set(null)
    this.joinCode = ''
    this.submissionSignal.set(null)
  }
}
