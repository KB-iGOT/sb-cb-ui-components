import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, SimpleChanges } from '@angular/core'
import { LiStatusPillKind } from '../li-status-pill/li-status-pill.component'

/** Up to two letters: the first letters of the first and last words of a name; '?' without one */
export function liInitials(name: string | null | undefined): string {
  const words = (name || '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) {
    return '?'
  }
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : [words[0]]
  return letters.map(word => Array.from(word)[0]).join('').toUpperCase()
}

/**
 * One person (screens spec §3.3): avatar (image, or initials), name, an optional second line, and on the right a
 * time, a chip and / or an ID. Every text is shown as text, never as HTML.
 */
@Component({
  selector: 'sb-uic-li-person-row',
  templateUrl: './li-person-row.component.html',
  styleUrls: ['./li-person-row.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiPersonRowComponent implements OnChanges {
  @Input() name = ''
  /** e.g. the designation (B22) */
  @Input() subtitle: string | null = null
  @Input() avatarUrl: string | null = null
  /** e.g. "1 min ago" */
  @Input() time: string | null = null
  @Input() chip: LiStatusPillKind | null = null
  @Input() chipLabel: string | null = null
  /** e.g. "KY-31077" */
  @Input() idText: string | null = null
  /** greys the row, e.g. someone who left */
  @Input() muted = false

  imageFailed = false

  constructor(private readonly cdr: ChangeDetectorRef) { }

  get initials(): string {
    return liInitials(this.name)
  }

  get showImage(): boolean {
    return !!this.avatarUrl && !this.imageFailed
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['avatarUrl']) {
      this.imageFailed = false
    }
  }

  onImageError(): void {
    this.imageFailed = true
    this.cdr.markForCheck()
  }
}
