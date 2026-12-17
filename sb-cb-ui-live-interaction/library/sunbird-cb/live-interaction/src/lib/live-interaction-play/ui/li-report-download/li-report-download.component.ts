import {
  ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, EventEmitter, HostListener, Input, OnChanges,
  Output,
} from '@angular/core'
import { LiIcons } from '../../services/li-icons'
import { LI_REPORT_DOWNLOAD_TYPES, LiReportDownloadType } from '../../services/li-report-api'
import { LI_PLAY_DEFAULT_LABELS, LiPlayLabels } from '../../tokens/li-play.tokens'

/**
 * "Download report": a button that opens a menu of the two CSV reports (Respondents, Question results); picking
 * one emits its type. The coordinator shows it in the tab row while Reports is open and does the download.
 */
@Component({
  selector: 'sb-uic-li-report-download',
  templateUrl: './li-report-download.component.html',
  styleUrls: ['./li-report-download.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiReportDownloadComponent implements OnChanges {
  @Input() labels: LiPlayLabels = LI_PLAY_DEFAULT_LABELS
  /** the report being downloaded; the button waits meanwhile */
  @Input() downloading: LiReportDownloadType | null = null
  /** no download now (the run is live) */
  @Input() disabled = false

  /** a menu option */
  @Output() download = new EventEmitter<LiReportDownloadType>()

  /** the menu is open */
  menuOpen = false
  readonly downloadTypes = LI_REPORT_DOWNLOAD_TYPES

  constructor(private readonly host: ElementRef<HTMLElement>, private readonly cdr: ChangeDetectorRef, _icons: LiIcons) {}

  ngOnChanges(): void {
    if (this.disabled || this.downloading) {
      this.menuOpen = false
    }
  }

  /** an option's label */
  downloadLabel(type: LiReportDownloadType): string {
    return type === 'RESPONDENTS' ? this.labels.downloadRespondents : this.labels.downloadQuestionResults
  }

  toggleMenu(): void {
    if (this.disabled || this.downloading) {
      return
    }
    this.menuOpen = !this.menuOpen
    if (this.menuOpen) {
      // the first option takes the focus, so the menu works from the keyboard
      setTimeout(() => this.focusItem(0))
    }
  }

  pick(type: LiReportDownloadType): void {
    this.menuOpen = false
    this.download.emit(type)
  }

  /** arrows move between the options; Escape closes the menu and gives the focus back to its button */
  onMenuKey(event: KeyboardEvent): void {
    const items = this.menuItems()
    const at = items.indexOf(document.activeElement as HTMLElement)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      this.focusItem(((at < 0 ? 0 : at + step) + items.length) % items.length)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      this.closeMenu(true)
    } else if (event.key === 'Tab') {
      this.closeMenu(false)
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (this.menuOpen && !this.host.nativeElement.contains(event.target as Node)) {
      this.closeMenu(false)
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.menuOpen) {
      this.closeMenu(true)
    }
  }

  private closeMenu(focusButton: boolean): void {
    this.menuOpen = false
    this.cdr.markForCheck()
    if (focusButton) {
      const button = this.host.nativeElement.querySelector('.li-reports-download-btn') as HTMLElement | null
      if (button) {
        button.focus()
      }
    }
  }

  private menuItems(): HTMLElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll('.li-reports-download-item')) as HTMLElement[]
  }

  private focusItem(index: number): void {
    const item = this.menuItems()[index]
    if (item) {
      item.focus()
    }
  }
}
