import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core'

export interface LiCloudWord {
  word: string
  count: number
  /** px */
  size: number
  /** 0, 1 or 2: a colour of the palette, from a hash of the word */
  colour: number
}

/** 0, 1 or 2 from the word itself, so a word keeps its colour between updates */
export function liWordColour(word: string): number {
  let hash = 0
  for (let i = 0; i < word.length; i += 1) {
    hash = (Math.imul(hash, 31) + word.charCodeAt(i)) >>> 0
  }
  return hash % 3
}

/**
 * The word-cloud layout (screens spec §3.5), with no library: the top `max` words by count, sized
 * min + (max − min) · log(count) / log(maxCount), placed heaviest in the middle and alternating outwards, so the
 * layout follows the counts alone and does not jump.
 */
export function liWordCloudLayout(words: [string, number][] | null | undefined, max = 30, minSize = 14,
                                  maxSize = 44): LiCloudWord[] {
  const merged = new Map<string, number>()
  ;(words || []).forEach(([word, count]) => {
    const text = String(word || '').trim()
    const value = Number(count)
    if (text && isFinite(value) && value > 0) {
      merged.set(text, (merged.get(text) || 0) + value)
    }
  })
  const sorted = Array.from(merged.entries())
    .sort((a, b) => (b[1] - a[1]) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(0, Math.max(0, max))
  if (!sorted.length) {
    return []
  }
  const maxCount = sorted[0][1]
  const sized = sorted.map(([word, count]) => ({
    word,
    count,
    size: Math.round(maxCount > 1 ? minSize + (maxSize - minSize) * Math.log(count) / Math.log(maxCount) : maxSize),
    colour: liWordColour(word),
  }))
  // centre-out: the heaviest in the middle, then one after it, one before it, …
  const laid: LiCloudWord[] = []
  sized.forEach((item, index) => index % 2 === 0 ? laid.push(item) : laid.unshift(item))
  return laid
}

/**
 * Words sized by count (screens spec §3.3, §3.5). New words fade and scale in; changed sizes ease. Words are shown
 * as text (Devanagari through the font fallback), never upper-cased.
 */
@Component({
  selector: 'sb-uic-li-word-cloud',
  templateUrl: './li-word-cloud.component.html',
  styleUrls: ['./li-word-cloud.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiWordCloudComponent implements OnChanges {
  @Input() words: [string, number][] | null = null
  @Input() max = 30
  /** px */
  @Input() minSize = 14
  @Input() maxSize = 44
  /** shown when there are no words yet */
  @Input() emptyLabel: string | null = null

  cloud: LiCloudWord[] = []

  ngOnChanges(): void {
    this.cloud = liWordCloudLayout(this.words, this.max, this.minSize, this.maxSize)
  }

  trackByWord(_index: number, item: LiCloudWord): string {
    return item.word
  }
}
