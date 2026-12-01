import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core'

export type LiBannerTone = 'info' | 'warn' | 'ended' | 'error'

/** A one-line notice across a panel (screens spec §3.3): reconnecting, can't reach, yet to be launched, closed */
@Component({
  selector: 'sb-uic-li-banner',
  templateUrl: './li-banner.component.html',
  styleUrls: ['./li-banner.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiBannerComponent {
  @Input() tone: LiBannerTone = 'info'
  @Input() text = ''
  /** an optional button at the end, e.g. Retry */
  @Input() actionLabel: string | null = null
  @Input() actionDisabled = false
  @Output() action = new EventEmitter<void>()

  get icon(): string {
    switch (this.tone) {
      case 'warn': return 'sync'
      case 'error': return 'cloud_off'
      case 'ended': return 'check_circle'
      default: return 'info'
    }
  }

  /** warnings and errors are announced straight away */
  get role(): string {
    return this.tone === 'warn' || this.tone === 'error' ? 'alert' : 'status'
  }
}
