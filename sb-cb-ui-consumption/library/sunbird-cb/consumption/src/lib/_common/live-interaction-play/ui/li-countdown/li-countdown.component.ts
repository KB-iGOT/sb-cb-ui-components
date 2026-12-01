import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
} from '@angular/core'
import { liToMillis } from '../../services/li-clock'
import { liFormatCountdown } from '../../services/rts-adapter'

export type LiCountdownState = 'running' | 'ending-soon' | 'closed' | 'no-limit'

/** how often the countdown is redrawn */
const LI_COUNTDOWN_TICK_MS = 250

/**
 * The question timer (screens spec §3.3): "0:30" counting down to endsAt on the server's clock. Under
 * endingSoonSec it pulses (and says "Ending soon" when given a label); closed answers show it stopped; no endsAt
 * means no time limit.
 */
@Component({
  selector: 'sb-uic-li-countdown',
  templateUrl: './li-countdown.component.html',
  styleUrls: ['./li-countdown.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiCountdownComponent implements OnChanges, OnDestroy {
  /** epoch ms or ISO, server time; null: no time limit */
  @Input() endsAt: number | string | null | undefined = null
  /** server time − device time, ms (LiClock.offsetMs) */
  @Input() clockOffset = 0
  /** answers are closed: the countdown stops */
  @Input() closed = false
  @Input() endingSoonSec = 10
  @Input() noLimitLabel = 'No time limit'
  /** shown while ending soon (the learner); none when null */
  @Input() endingSoonLabel: string | null = null

  state: LiCountdownState = 'no-limit'
  text = ''

  private timer: any = null

  constructor(private readonly cdr: ChangeDetectorRef, private readonly zone: NgZone) { }

  ngOnChanges(): void {
    this.update()
    this.schedule()
  }

  ngOnDestroy(): void {
    this.stop()
  }

  /** ms left on the server's clock; null without a limit */
  remaining(): number | null {
    const end = liToMillis(this.endsAt)
    return end === null ? null : Math.max(0, end - (Date.now() + (Number(this.clockOffset) || 0)))
  }

  private update(): boolean {
    const left = this.remaining()
    let state: LiCountdownState
    let text: string
    if (left === null) {
      state = this.closed ? 'closed' : 'no-limit'
      text = this.noLimitLabel
    } else {
      text = liFormatCountdown(left)
      if (this.closed || left <= 0) {
        state = 'closed'
      } else {
        state = left <= this.endingSoonSec * 1000 ? 'ending-soon' : 'running'
      }
    }
    const changed = state !== this.state || text !== this.text
    this.state = state
    this.text = text
    return changed
  }

  /** ticks only while it runs; a stopped one keeps the time it stopped at */
  private schedule(): void {
    const running = this.state === 'running' || this.state === 'ending-soon'
    if (!running) {
      this.stop()
      return
    }
    if (this.timer) {
      return
    }
    this.zone.runOutsideAngular(() => {
      this.timer = setInterval(() => {
        if (this.update()) {
          this.zone.run(() => this.cdr.markForCheck())
        }
        if (this.state === 'closed') {
          this.stop()
        }
      }, LI_COUNTDOWN_TICK_MS)
    })
  }

  private stop(): void {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }
}
