import { ChangeDetectionStrategy, Component, Input } from '@angular/core'

export type LiStatusPillKind =
  'live' | 'paused' | 'ended' | 'waiting' | 'completed' | 'showing' | 'joined' | 'left' | 'responded'

/** default text; a host's labels come in through the label input */
export const LI_STATUS_PILL_TEXT: Record<LiStatusPillKind, string> = {
  live: 'Live',
  paused: 'Paused',
  ended: 'Ended',
  waiting: 'Not started',
  completed: 'Completed',
  showing: 'Currently Showing',
  joined: 'Joined',
  left: 'Left',
  responded: 'responded',
}

/** A status chip (screens spec §3.3): Live, Paused, Ended, Completed, Currently Showing, Joined, Left, N responded */
@Component({
  selector: 'sb-uic-li-status-pill',
  templateUrl: './li-status-pill.component.html',
  styleUrls: ['./li-status-pill.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiStatusPillComponent {
  @Input() kind: LiStatusPillKind = 'live'
  /** overrides the default text */
  @Input() label: string | null = null
  /** 'responded' only: "N responded" */
  @Input() count: number | null = null

  get text(): string {
    const label = this.label || LI_STATUS_PILL_TEXT[this.kind] || ''
    return this.kind === 'responded' ? `${this.count || 0} ${label}` : label
  }

  get dot(): boolean {
    return this.kind === 'live' || this.kind === 'responded'
  }
}
