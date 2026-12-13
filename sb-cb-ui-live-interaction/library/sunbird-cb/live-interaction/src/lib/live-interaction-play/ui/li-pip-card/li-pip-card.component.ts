import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  Output,
  ViewChild,
} from '@angular/core'
import { LiPipView } from '../../models/li-learner.model'
import { liToMillis } from '../../services/li-clock'
import { liFormatCountdown } from '../../services/rts-adapter'
import { LI_PLAY_DEFAULT_LABELS, LiPlayLabels } from '../../tokens/li-play.tokens'

export type LiPipCardLabels = Pick<LiPlayLabels,
  'pipLive' | 'pipNotStarted' | 'pipReconnecting' | 'pipOffline' | 'pipEnded' | 'pipDefaultTitle' | 'pipGenericTitle'
  | 'pipNotStartedTitle' | 'pipNotStartedBody' | 'pipQuestionTitle' | 'pipQuestionOpen' | 'pipQuestionBody' | 'pipTimeLeft'
  | 'pipEndedTitle' | 'pipExpand' | 'pipClose' | 'pipMove' | 'pipRegion' | 'learnerRecordedTitle' | 'learnerRecordedBody'
  | 'learnerTimesUpTitle' | 'learnerTimesUp' | 'learnerTimesUpBody' | 'learnerReconnecting' | 'learnerLostTitle'
  | 'learnerRejoin'>

/** where the PiP sits: its top-left corner in the window, px */
export interface LiPipPosition {
  x: number
  y: number
}

/** the status pill in the header */
export type LiPipPill = 'live' | 'not-started' | 'reconnecting' | 'offline' | 'ended'

/** the body's icon in a soft circle */
type LiPipIcon = 'people' | 'hourglass' | 'timer' | 'done' | 'sync' | 'offline' | 'ended'

/** an arrow key moves the PiP this far; with Shift, four times as far */
export const LI_PIP_KEY_STEP = 16
const TICK_MS = 250
/** keep this much of the window between the PiP and its edges */
const EDGE = 8

const PILLS: Record<LiPipView, LiPipPill> = {
  'generic': 'live',
  'not-started': 'not-started',
  'question': 'live',
  'answered': 'live',
  'times-up': 'live',
  'reconnecting': 'reconnecting',
  'lost': 'offline',
  'ended': 'ended',
}

const ICONS: Record<LiPipView, LiPipIcon> = {
  'generic': 'people',
  'not-started': 'hourglass',
  'question': 'timer',
  'answered': 'done',
  'times-up': 'timer',
  'reconnecting': 'sync',
  'lost': 'offline',
  'ended': 'ended',
}

/**
 * The PiP (learner spec §3.4, states 1–7): a dark navy header (drag handle, status pill, the form's title, Expand,
 * Close) over a white body (an icon in a soft circle, a title, a line, and Rejoin when the connection is lost). While
 * a question is open an orange bar under the header counts down. Notifier only: nothing can be answered here.
 *
 * Presentational: the container (sb-uic-li-pip) gives it the state and handles expand, close, rejoin and moved. It
 * can be dragged by the handle, or moved with the arrow keys on it; on phone widths it is a full-width bottom bar.
 */
@Component({
  selector: 'sb-uic-li-pip-card',
  templateUrl: './li-pip-card.component.html',
  styleUrls: ['./li-pip-card.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiPipCardComponent implements OnChanges, OnDestroy {
  @Input() view: LiPipView = 'generic'
  /** the form's title; "Live session" without one */
  @Input() title = ''
  /** 1-based, when the push says which question it is */
  @Input() questionNumber: number | null = null
  /** the open question's end, server time (epoch ms or ISO); null: no time limit */
  @Input() endsAt: number | string | null | undefined = null
  /** the question's time limit, for the bar */
  @Input() timerSec: number | null | undefined = null
  /** server time − device time, ms */
  @Input() clockOffset = 0
  /** null: the default corner (bottom right) */
  @Input() position: LiPipPosition | null = null
  @Input() labels: LiPipCardLabels = LI_PLAY_DEFAULT_LABELS

  @Output() readonly expand = new EventEmitter<void>()
  @Output() readonly closed = new EventEmitter<void>()
  @Output() readonly rejoin = new EventEmitter<void>()
  @Output() readonly moved = new EventEmitter<LiPipPosition>()

  /** the card itself (the host has no box: display contents) */
  @ViewChild('pip', { static: true }) pip!: ElementRef<HTMLElement>

  /** ms left on the open question; null without a limit */
  remainingMs: number | null = null
  /** where it is while being dragged; the input otherwise */
  livePosition: LiPipPosition | null = null

  private timer: any = null
  private drag: { pointerId: number, dx: number, dy: number } | null = null

  constructor(
    private readonly cdr: ChangeDetectorRef,
    private readonly zone: NgZone,
  ) { }

  ngOnChanges(): void {
    if (!this.drag) {
      this.livePosition = this.position
    }
    this.updateRemaining()
    this.schedule()
  }

  ngOnDestroy(): void {
    this.stopTimer()
  }

  get pill(): LiPipPill {
    return PILLS[this.view] || 'live'
  }

  get pillText(): string {
    switch (this.pill) {
      case 'not-started': return this.labels.pipNotStarted
      case 'reconnecting': return this.labels.pipReconnecting
      case 'offline': return this.labels.pipOffline
      case 'ended': return this.labels.pipEnded
      default: return this.labels.pipLive
    }
  }

  get icon(): LiPipIcon {
    return ICONS[this.view] || 'people'
  }

  get heading(): string {
    return (this.title || '').trim() || this.labels.pipDefaultTitle
  }

  get bodyTitle(): string {
    const n = this.questionNumber
    switch (this.view) {
      case 'not-started': return this.labels.pipNotStartedTitle
      case 'question': return n === null ? this.labels.pipQuestionOpen : this.labels.pipQuestionTitle.replace('{n}', String(n))
      case 'answered': return this.labels.learnerRecordedTitle
      case 'times-up': return n === null ? this.labels.learnerTimesUp : this.labels.learnerTimesUpTitle.replace('{n}', String(n))
      case 'reconnecting': return this.labels.learnerReconnecting
      case 'lost': return this.labels.learnerLostTitle
      case 'ended': return this.labels.pipEndedTitle
      default: return this.labels.pipGenericTitle
    }
  }

  get bodyLine(): string {
    switch (this.view) {
      case 'not-started': return this.labels.pipNotStartedBody
      case 'question': {
        const left = this.remainingMs
        return left === null
          ? this.labels.pipQuestionBody
          : `${this.labels.pipQuestionBody} · ${this.labels.pipTimeLeft.replace('{t}', liFormatCountdown(left))}`
      }
      case 'answered': return this.labels.learnerRecordedBody
      case 'times-up': return this.labels.learnerTimesUpBody
      default: return ''
    }
  }

  /** 0 to 1: the share of the question's time left, for the bar; null: no bar */
  get progress(): number | null {
    if (this.view !== 'question' || this.remainingMs === null || !this.timerSec) {
      return null
    }
    return Math.max(0, Math.min(1, this.remainingMs / (this.timerSec * 1000)))
  }

  get positioned(): boolean {
    return !!this.livePosition
  }

  // ---- drag by the handle ----

  onPointerDown(event: PointerEvent): void {
    if (event.button !== undefined && event.button !== 0) {
      return
    }
    const rect = this.pip.nativeElement.getBoundingClientRect()
    this.drag = { pointerId: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top }
    const target = event.target as HTMLElement
    if (target && target.setPointerCapture) {
      try {
        target.setPointerCapture(event.pointerId)
      } catch {
        // not capturable: the moves still arrive while the pointer is over the handle
      }
    }
    event.preventDefault()
  }

  onPointerMove(event: PointerEvent): void {
    const drag = this.drag
    if (!drag || drag.pointerId !== event.pointerId) {
      return
    }
    this.livePosition = this.clamp({ x: event.clientX - drag.dx, y: event.clientY - drag.dy })
    this.cdr.markForCheck()
  }

  onPointerUp(event: PointerEvent): void {
    const drag = this.drag
    if (!drag || drag.pointerId !== event.pointerId) {
      return
    }
    this.drag = null
    if (this.livePosition) {
      this.moved.emit(this.livePosition)
    }
  }

  /** the arrow keys move it too (accessibility) */
  onHandleKey(event: KeyboardEvent): void {
    const step = event.shiftKey ? LI_PIP_KEY_STEP * 4 : LI_PIP_KEY_STEP
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    const move = moves[event.key]
    if (!move) {
      return
    }
    event.preventDefault()
    const rect = this.pip.nativeElement.getBoundingClientRect()
    const from = this.livePosition || { x: rect.left, y: rect.top }
    this.livePosition = this.clamp({ x: from.x + move[0], y: from.y + move[1] })
    this.moved.emit(this.livePosition)
  }

  /** inside the window, with a small margin */
  private clamp(position: LiPipPosition): LiPipPosition {
    const rect = this.pip.nativeElement.getBoundingClientRect()
    const width = rect.width || 0
    const height = rect.height || 0
    const maxX = Math.max(EDGE, (typeof window !== 'undefined' ? window.innerWidth : 0) - width - EDGE)
    const maxY = Math.max(EDGE, (typeof window !== 'undefined' ? window.innerHeight : 0) - height - EDGE)
    return {
      x: Math.round(Math.min(maxX, Math.max(EDGE, position.x))),
      y: Math.round(Math.min(maxY, Math.max(EDGE, position.y))),
    }
  }

  // ---- the countdown ----

  private updateRemaining(): boolean {
    let left: number | null = null
    if (this.view === 'question') {
      const end = liToMillis(this.endsAt)
      left = end === null ? null : Math.max(0, end - (Date.now() + (Number(this.clockOffset) || 0)))
    }
    const changed = left === null || this.remainingMs === null
      ? left !== this.remainingMs
      : Math.ceil(left / 1000) !== Math.ceil(this.remainingMs / 1000) || Math.abs(left - this.remainingMs) >= TICK_MS
    this.remainingMs = left
    return changed
  }

  private schedule(): void {
    if (this.remainingMs === null || this.remainingMs <= 0) {
      this.stopTimer()
      return
    }
    if (this.timer) {
      return
    }
    this.zone.runOutsideAngular(() => {
      this.timer = setInterval(() => {
        if (this.updateRemaining()) {
          this.zone.run(() => this.cdr.markForCheck())
        }
        if (this.remainingMs === null || this.remainingMs <= 0) {
          this.stopTimer()
        }
      }, TICK_MS)
    })
  }

  private stopTimer(): void {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }
}
