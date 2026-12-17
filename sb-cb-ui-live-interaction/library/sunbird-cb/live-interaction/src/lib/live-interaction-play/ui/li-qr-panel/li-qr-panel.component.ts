import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core'

/**
 * The join QR on the lobby's blue panel (screens spec §2.2): blurred with a call to action over it before launch,
 * sharp with the join code under it once live, blurred again with a message when ended. The image comes from
 * the host (B23); the panel draws no QR itself.
 */
@Component({
  selector: 'sb-uic-li-qr-panel',
  templateUrl: './li-qr-panel.component.html',
  styleUrls: ['./li-qr-panel.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiQrPanelComponent {
  @Input() imageUrl: string | null = null
  @Input() qrAlt = 'QR code'
  /** the typed join code, shown under a sharp QR */
  @Input() code: string | null = null
  @Input() codeLabel: string | null = null
  @Input() blurred = true
  /** the button over a blurred QR, e.g. Launch Live Interaction; none when null */
  @Input() ctaLabel: string | null = null
  /** spinner and busyLabel on the button, which is disabled meanwhile */
  @Input() ctaBusy = false
  @Input() ctaBusyLabel: string | null = null
  @Input() ctaDisabled = false
  /** shown over a blurred QR instead of the button, e.g. Session ended */
  @Input() message: string | null = null
  @Input() messageActionLabel: string | null = null
  /** the top-right button, e.g. Display QR in Stage View; none when null */
  @Input() stageLabel: string | null = null
  @Input() stageDisabled = false
  /** a note in the top-right instead of the stage button, e.g. Session already completed; none when null */
  @Input() stageNote: string | null = null

  @Output() cta = new EventEmitter<void>()
  @Output() stage = new EventEmitter<void>()
  @Output() messageAction = new EventEmitter<void>()

  get showCode(): boolean {
    return !this.blurred && !!this.code
  }

  get showCta(): boolean {
    return this.blurred && !this.message && !!this.ctaLabel
  }

  onCta(): void {
    if (!this.ctaBusy && !this.ctaDisabled) {
      this.cta.emit()
    }
  }
}
