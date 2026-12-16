import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  OnDestroy,
  Optional,
  Output,
  computed,
  effect,
  signal,
  untracked,
} from '@angular/core'
import { MatDialog } from '@angular/material/dialog'
import { Subscription } from 'rxjs'
import { LiExpandRequest } from '../../models/li-learner.model'
import { LiLearnerSession } from '../../services/li-learner-session'
import { LI_TELEMETRY_ACTIONS, LiTelemetry } from '../../services/li-telemetry'
import { LI_PLAY_DEFAULT_LABELS } from '../../tokens/li-play.tokens'
import { liAskToLeave } from '../../ui/li-leave-dialog/li-leave-dialog.component'
import { LiPipPosition } from '../../ui/li-pip-card/li-pip-card.component'

/** sessionStorage key of the PiP's position */
export const LI_PIP_POSITION_KEY = 'li-pip-position'
/** "Session ended" shows this long, then the PiP goes */
export const LI_PIP_ENDED_MS = 5000

/** the kept position, or null; bad or missing data is ignored */
export function liReadPipPosition(storage: Pick<Storage, 'getItem'> | null): LiPipPosition | null {
  try {
    const raw = storage ? storage.getItem(LI_PIP_POSITION_KEY) : null
    const value = raw ? JSON.parse(raw) : null
    return value && isFinite(value.x) && isFinite(value.y) ? { x: Number(value.x), y: Number(value.y) } : null
  } catch {
    return null
  }
}

function sessionStore(): Storage | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null
  } catch {
    // storage blocked (privacy settings)
    return null
  }
}

/**
 * The learner's PiP (learner spec §3.4): mounted once in the portal's app shell. It follows LiLearnerSession and shows
 * while a Live Interaction is open and its stage is not on screen — on another resource, the program page, or any
 * other page — so the learner sees the run's state without the player.
 *
 * Expand asks the host to go back (LiLearnerSession.expand$, and the expand output here); × asks to leave (§3.5) and
 * then closes the Live Interaction; Rejoin reconnects after "Connection lost". "Session ended" shows for 5 s. The
 * position is kept for the browser session. Without LiLearnerSession (the app did not provide it) it renders nothing.
 */
@Component({
  selector: 'sb-uic-li-pip',
  templateUrl: './li-pip.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [LiTelemetry],
  standalone: false,
})
export class LiPipComponent implements OnDestroy {
  /** Expand: where to go back to, as the host gave it to the stage */
  @Output() readonly expand = new EventEmitter<LiExpandRequest>()

  readonly labels = this.session ? this.session.config.labels : LI_PLAY_DEFAULT_LABELS
  readonly position = signal<LiPipPosition | null>(liReadPipPosition(sessionStore()))

  readonly visible = computed(() => !!this.session && this.session.pipVisible())
  readonly view = computed(() => this.session ? this.session.pipView() : null)
  readonly title = computed(() => this.session ? this.session.title() : '')
  readonly questionNumber = computed(() => {
    const index = this.session ? this.session.store.pushIndex() : null
    return index === null ? null : index + 1
  })
  readonly endsAt = computed(() => {
    const push = this.session ? this.session.store.push() : null
    return push ? push.endsAt : null
  })
  /**
   * The question's time limit, for the bar. A learner's QUESTION_PUSHED has endsAt but not timerSec (runtime spec
   * §4.9), so without it the time left when this push was first seen stands in (exact: the PiP lives in the shell and
   * sees every push arrive).
   */
  readonly timerSec = computed(() => {
    const push = this.session ? this.session.store.push() : null
    if (!push) {
      return null
    }
    if (push.timerSec) {
      return push.timerSec
    }
    // a new deadline on the same push (the coordinator added time) starts the bar again from the time now left
    const key = `${push.pushId}|${push.endsAt}`
    if (!this.firstSeen || this.firstSeen.key !== key) {
      const left = this.session ? this.session.clock.remaining(push.endsAt) : null
      this.firstSeen = { key, sec: left === null ? null : Math.max(1, Math.ceil(left / 1000)) }
    }
    return this.firstSeen.sec
  })
  readonly clockOffset = computed(() => {
    if (!this.session) {
      return 0
    }
    // re-read as frames arrive
    this.session.store.state()
    return this.session.clock.offsetMs
  })

  /** the time left on each push and deadline when it was first seen */
  private firstSeen: { key: string, sec: number | null } | null = null
  private endedTimer: any = null
  private readonly subs = new Subscription()

  /** "Session ended" for 5 s while shown, then the Live Interaction is closed */
  private readonly endedEffect = effect(() => {
    const ended = this.visible() && this.view() === 'ended'
    untracked(() => {
      if (ended && !this.endedTimer) {
        this.endedTimer = setTimeout(() => {
          this.endedTimer = null
          const session = this.session
          if (!session || session.pipView() !== 'ended') {
            return
          }
          if (session.onStage()) {
            // minimized on the player: the stage shows the end in full
            session.restore()
          } else {
            session.dismiss()
          }
        }, LI_PIP_ENDED_MS)
      } else if (!ended) {
        this.clearEnded()
      }
    })
  })

  /** the telemetry object follows the open Live Interaction */
  private readonly contextEffect = effect(() => {
    const context = this.session ? this.session.context() : null
    untracked(() => this.telemetry.setContext(context))
  })

  constructor(
    @Optional() readonly session: LiLearnerSession | null,
    private readonly dialog: MatDialog,
    private readonly telemetry: LiTelemetry,
  ) {
    if (session) {
      this.subs.add(session.expand$.subscribe(request => this.expand.emit(request)))
    }
  }

  ngOnDestroy(): void {
    this.clearEnded()
    this.subs.unsubscribe()
  }

  onExpand(): void {
    if (this.session) {
      this.telemetry.interact('pip', LI_TELEMETRY_ACTIONS.pipExpand)
      this.session.expand()
    }
  }

  /** ×: ask (§3.5); Leave closes the Live Interaction, so the PiP goes */
  onClose(): void {
    const session = this.session
    if (!session) {
      return
    }
    this.telemetry.interact('pip', LI_TELEMETRY_ACTIONS.pipClose)
    if (!session.joined()) {
      // nothing to leave: the learner only opened it (not started / started)
      session.leave(true)
      return
    }
    this.subs.add(liAskToLeave(this.dialog, this.labels).subscribe(leave => {
      this.telemetry.interact('leave-dialog', leave ? LI_TELEMETRY_ACTIONS.learnerLeave : LI_TELEMETRY_ACTIONS.learnerStay)
      if (leave) {
        session.leave(true)
      }
    }))
  }

  onRejoin(): void {
    if (this.session) {
      this.telemetry.interact('pip', LI_TELEMETRY_ACTIONS.pipRejoin)
      this.session.rejoin()
    }
  }

  onMoved(position: LiPipPosition): void {
    this.position.set(position)
    const storage = sessionStore()
    try {
      if (storage) {
        storage.setItem(LI_PIP_POSITION_KEY, JSON.stringify(position))
      }
    } catch {
      // not kept: it starts in the corner next time
    }
  }

  private clearEnded(): void {
    if (this.endedTimer) {
      clearTimeout(this.endedTimer)
      this.endedTimer = null
    }
  }
}
