import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core'

export interface LiTimerControlLabels {
  timer: string
  timerInfo: string
  timerUnit: string
  timerDecrease: string
  timerIncrease: string
}

/**
 * The deck's timer setting (screens spec §2.3): a toggle (off: no time limit) and, when on, "− ⏱ 30 sec +" that
 * steps by `step` within min and max. It only emits; the container decides what a change sends.
 */
@Component({
  selector: 'sb-uic-li-timer-control',
  templateUrl: './li-timer-control.component.html',
  styleUrls: ['./li-timer-control.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiTimerControlComponent {
  @Input() enabled = true
  @Input() seconds = 30
  @Input() step = 10
  @Input() min = 10
  @Input() max = 600
  @Input() disabled = false
  @Input() labels: LiTimerControlLabels = {
    timer: 'Timer', timerInfo: '', timerUnit: 'sec', timerDecrease: 'Less time', timerIncrease: 'More time',
  }

  @Output() enabledChange = new EventEmitter<boolean>()
  @Output() secondsChange = new EventEmitter<number>()

  get canDecrease(): boolean {
    return !this.disabled && this.seconds > this.min
  }

  get canIncrease(): boolean {
    return !this.disabled && this.seconds < this.max
  }

  toggle(): void {
    if (!this.disabled) {
      this.enabledChange.emit(!this.enabled)
    }
  }

  /** one step down (−1) or up (+1), kept within min and max */
  change(direction: 1 | -1): void {
    if (this.disabled) {
      return
    }
    const next = Math.min(this.max, Math.max(this.min, this.seconds + direction * this.step))
    if (next !== this.seconds) {
      this.secondsChange.emit(next)
    }
  }
}
