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
import { MatDialog } from '@angular/material/dialog'
import { MatSnackBar } from '@angular/material/snack-bar'
import { Observable, Subscription } from 'rxjs'
import { take } from 'rxjs/operators'
import { ConfirmationDialogComponent } from '../../../dialog-components/confirmation-dialog/confirmation-dialog.component'
import {
  LiContext,
  LiCoordinatorTab,
  LiOpenStage,
  LiPerson,
  LiPlayView,
  LiQuestionGroupDetail,
} from '../../models/li-play.model'
import { LiClock } from '../../services/li-clock'
import { LiStageChannel } from '../../services/li-stage-channel'
import { RTS_ERROR_TIMEOUT, RtsConnection, RtsRequestError, liSocketConnectionFactory } from '../../services/rts-connection'
import { RtsSessionStore } from '../../services/rts-session.store'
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
import { LiBannerTone } from '../../ui/li-banner/li-banner.component'
import { LiStatusPillKind } from '../../ui/li-status-pill/li-status-pill.component'

export interface LiLobbyRow {
  person: LiPerson
  /** "1 min ago"; '' without a join time (B9) */
  time: string
  chip: LiStatusPillKind
  chipLabel: string
}

export interface LiCoordinatorBanner {
  tone: LiBannerTone
  text: string
  /** Retry, when there is something to retry */
  action: string | null
}

/** true when both name the same Live Interaction of the same batch session */
export function liSameContext(a: LiContext | null | undefined, b: LiContext | null | undefined): boolean {
  if (!a || !b) {
    return a === b
  }
  return a.programId === b.programId && a.batchId === b.batchId && a.sessionId === b.sessionId && a.groupId === b.groupId
}

const LI_COORDINATOR_TABS: LiCoordinatorTab[] = ['lobby', 'deck', 'reports']

/** how often "1 min ago" is refreshed */
const LI_RELATIVE_TIME_TICK_MS = 30000

/**
 * The Program Coordinator's run-time page (screens spec §2, §3.4): header with the Coordinator | Stage View
 * switch, the View Lobby | Question Deck | Reports tabs, and the View Lobby (QR panel, launch, people joining).
 * It owns its connection and store; on init it joins and connects, on destroy it sends LEAVE and closes.
 * The host provides LI_PLAY_HOST, and may provide LIVE_INTERACTION_PLAY_CONFIG and LI_RTS_CONNECTION_FACTORY.
 */
@Component({
  selector: 'sb-uic-li-coordinator',
  templateUrl: './li-coordinator.component.html',
  styleUrls: ['./li-coordinator.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [LiClock, RtsSessionStore, LiStageChannel],
  standalone: false,
})
export class LiCoordinatorComponent implements OnInit, OnChanges, OnDestroy {
  /** which Live Interaction of which batch session */
  @Input() context: LiContext | null = null
  /** the open tab, e.g. from ?tab=; anything else opens the lobby */
  @Input() set tab(value: LiCoordinatorTab | string | null) {
    this.activeTab.set(LI_COORDINATOR_TABS.indexOf(value as LiCoordinatorTab) >= 0 ? value as LiCoordinatorTab : 'lobby')
  }

  /** a tab was picked; the host may sync ?tab= */
  @Output() tabChange = new EventEmitter<LiCoordinatorTab>()
  /** back was confirmed (or nothing was running); the host navigates away */
  @Output() back = new EventEmitter<void>()
  /** open or focus the stage tab: the header switch, or Display QR in Stage View */
  @Output() openStage = new EventEmitter<LiOpenStage>()

  readonly config: LiPlayConfig
  readonly labels: LiPlayConfig['labels']
  readonly connection: RtsConnection

  readonly activeTab = signal<LiCoordinatorTab>('lobby')
  readonly group = signal<LiQuestionGroupDetail | null>(null)
  readonly rtsCode = signal<string | null>(null)
  readonly qrUrl = signal<string | null>(null)
  /** START_SESSION sent, no reply yet */
  readonly launching = signal(false)
  /** the join code could not be read */
  readonly setupFailed = signal(false)
  private readonly tick = signal(0)

  readonly tabs: { key: LiCoordinatorTab, label: string }[]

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

  /** the QR is sharp only while the run is LIVE or PAUSED */
  readonly qrBlurred = computed(() => !this.store.isRunning())
  readonly ended = computed(() => this.store.status() === 'ENDED')
  readonly canLaunch = computed(() =>
    this.store.connection() === 'open' && this.store.status() === 'WAITING' && !this.launching())

  readonly statusPill = computed<{ kind: LiStatusPillKind, label: string } | null>(() => {
    switch (this.store.status()) {
      case 'WAITING': return { kind: 'waiting', label: this.labels.waiting }
      case 'LIVE': return { kind: 'live', label: this.labels.live }
      case 'PAUSED': return { kind: 'paused', label: this.labels.paused }
      case 'ENDED': return { kind: 'ended', label: this.labels.ended }
      default: return null
    }
  })

  readonly banner = computed<LiCoordinatorBanner | null>(() => {
    if (this.setupFailed() || this.store.connectionProblem() === 'UNREACHABLE') {
      return { tone: 'error', text: this.labels.unreachable, action: this.labels.retry }
    }
    if (this.store.connectionProblem() === 'FULL') {
      return { tone: 'error', text: this.labels.sessionFull, action: null }
    }
    if (this.store.connection() === 'reconnecting') {
      return { tone: 'warn', text: this.labels.reconnecting, action: null }
    }
    if (this.store.connection() === 'connecting') {
      return { tone: 'info', text: this.labels.connecting, action: null }
    }
    return null
  })

  readonly rows = computed<LiLobbyRow[]>(() => {
    this.tick()
    const now = this.clock.now()
    return this.store.participants().map(person => ({
      person,
      time: this.clock.relative(person.joinedAt, this.labels, now),
      chip: person.connected ? 'joined' : 'left',
      chipLabel: person.connected ? this.labels.joined : this.labels.left,
    }))
  })

  private started = false
  private destroyed = false
  private readonly subs = new Subscription()
  /** the work for the current context; dropped when the context changes */
  private runSubs = new Subscription()
  /** bumped when the context changes, so replies for the old room are ignored */
  private run = 0
  private tickTimer: any = null

  constructor(
    readonly store: RtsSessionStore,
    private readonly clock: LiClock,
    private readonly stageChannel: LiStageChannel,
    private readonly dialog: MatDialog,
    private readonly snackBar: MatSnackBar,
    private readonly zone: NgZone,
    @Inject(LI_PLAY_HOST) private readonly host: LiPlayHost,
    @Optional() @Inject(LIVE_INTERACTION_PLAY_CONFIG) configInput: LiPlayConfigInput | null,
    @Optional() @Inject(LI_RTS_CONNECTION_FACTORY) connectionFactory: LiRtsConnectionFactory | null,
  ) {
    this.config = resolveLiPlayConfig(configInput)
    this.labels = this.config.labels
    this.tabs = [
      { key: 'lobby', label: this.labels.tabLobby },
      { key: 'deck', label: this.labels.tabDeck },
      { key: 'reports', label: this.labels.tabReports },
    ]
    this.connection = (connectionFactory || liSocketConnectionFactory)({ host, config: this.config })
    this.store.attach(this.connection)
    this.subs.add(this.store.errors$.subscribe(error => this.toast(error.message || error.code)))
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
      this.tickTimer = setInterval(() => this.zone.run(() => this.tick.update(value => value + 1)), LI_RELATIVE_TIME_TICK_MS)
    })
  }

  ngOnDestroy(): void {
    this.destroyed = true
    if (this.tickTimer) {
      clearInterval(this.tickTimer)
      this.tickTimer = null
    }
    this.subs.unsubscribe()
    this.runSubs.unsubscribe()
    this.connection.leave()
    this.store.detach()
    this.stageChannel.close()
  }

  selectTab(tab: LiCoordinatorTab): void {
    if (tab !== this.activeTab()) {
      this.activeTab.set(tab)
      this.tabChange.emit(tab)
    }
  }

  onViewChange(view: LiPlayView): void {
    if (view === 'stage') {
      this.openStage.emit({ rtsCode: this.rtsCode(), reason: 'switch' })
    }
  }

  /** Display QR in Stage View: the host opens or focuses the stage tab, which is told to show the QR */
  displayQrInStage(): void {
    this.openStage.emit({ rtsCode: this.rtsCode(), reason: 'qr' })
    this.stageChannel.post('SHOW_QR')
  }

  /** Back confirms while the run is LIVE or PAUSED (R12); leaving sends LEAVE when the page is destroyed */
  onBack(): void {
    if (!this.store.isRunning() && !this.launching()) {
      this.back.emit()
      return
    }
    this.confirm(this.labels.leaveConfirm, this.labels.leaveConfirmYes, 'warning', 'warning').subscribe(confirmed => {
      if (confirmed) {
        this.back.emit()
      }
    })
  }

  /** Launch Live Interaction: confirm, then START_SESSION; the button spins until the reply */
  launch(): void {
    if (!this.canLaunch()) {
      return
    }
    this.confirm(this.labels.launchConfirm, this.labels.launchConfirmYes, 'primary', 'play_circle').subscribe(confirmed => {
      if (confirmed && this.canLaunch()) {
        this.startSession()
      }
    })
  }

  viewReport(): void {
    this.selectTab('reports')
  }

  /** Retry after "Can't reach live service" */
  retry(): void {
    if (this.setupFailed() || !this.rtsCode()) {
      this.setupFailed.set(false)
      this.started = false
      this.start()
      return
    }
    this.connection.retry()
  }

  trackByTab(_index: number, tab: { key: LiCoordinatorTab }): string {
    return tab.key
  }

  trackByUser(_index: number, row: LiLobbyRow): string {
    return row.person.userId
  }

  private start(): void {
    const context = this.context
    if (this.started || this.destroyed || !context) {
      return
    }
    this.started = true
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
    this.runSubs.add(this.host.getQrImageUrl(code).pipe(take(1)).subscribe({
      next: url => this.qrUrl.set(url || null),
      error: () => this.qrUrl.set(null),
    }))
    this.connection.connect(code)
  }

  /** another room: leave this one, clear what belongs to it, and start again */
  private resetRun(): void {
    this.run += 1
    this.runSubs.unsubscribe()
    this.runSubs = new Subscription()
    this.connection.leave()
    this.stageChannel.close()
    this.group.set(null)
    this.rtsCode.set(null)
    this.qrUrl.set(null)
    this.setupFailed.set(false)
    this.launching.set(false)
    this.store.reset()
    this.started = false
  }

  private startSession(): void {
    const run = this.run
    this.launching.set(true)
    this.connection.request('START_SESSION', {}).then(
      () => {
        if (run === this.run) {
          this.launching.set(false)
        }
      },
      (error: RtsRequestError) => {
        if (run !== this.run) {
          return
        }
        this.launching.set(false)
        if (!this.destroyed) {
          this.toast(error && error.code === RTS_ERROR_TIMEOUT ? this.labels.requestTimeout : this.labels.launchFailed)
        }
      },
    )
  }

  private confirm(description: string, yes: string, type: string, iconName: string): Observable<boolean> {
    return new Observable<boolean>(subscriber => {
      const ref = this.dialog.open(ConfirmationDialogComponent, {
        width: '420px',
        autoFocus: false,
        data: {
          iconName,
          type,
          description,
          buttonsPositionClass: 'justify-center',
          buttons: [
            { text: this.labels.cancel, response: false, classes: 'btn-out-line' },
            { text: yes, response: true, classes: 'succes-button' },
          ],
        },
      })
      const sub = ref.afterClosed().pipe(take(1)).subscribe(result => {
        subscriber.next(result === true)
        subscriber.complete()
      })
      this.subs.add(sub)
      return () => sub.unsubscribe()
    })
  }

  private toast(message: string): void {
    if (message) {
      this.snackBar.open(message, undefined, { duration: 4000 })
    }
  }
}
