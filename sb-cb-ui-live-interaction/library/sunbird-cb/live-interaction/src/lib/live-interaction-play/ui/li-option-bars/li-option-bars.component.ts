import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core'
import { LiOption } from '../../models/li-question.model'
import { liOptionImageAlt } from '../../services/rts-adapter'

/** leader: the most chosen (live); other: the rest (live); correct: the answer key after reveal; report: a report bar */
export type LiBarTone = 'leader' | 'other' | 'correct' | 'report' | 'empty'

export interface LiBarRow {
  id: string
  /** rich text, shown sanitized */
  text: string
  /** an image option */
  imageUrl?: string | null
  count: number
  /** 0–100, whole */
  percent: number
  tone: LiBarTone
  correct: boolean
  /** the viewer's own choice (learner) */
  mine: boolean
}

/** the whole percentage of total, 0 without a total */
export function liPercent(count: number, total: number): number {
  return total > 0 ? Math.min(100, Math.round(count / total * 100)) : 0
}

/**
 * The bars' rows: percentages of the total (respondents; the sum of the counts without one), the leading option(s)
 * on a live chart (they keep these colours after reveal, the correct option turning green), purple / green on a report.
 */
export function liBarRows(options: LiOption[], counts: number[], total: number | null, correctIds: string[],
                          revealed: boolean, variant: 'live' | 'report', highlightId: string | null = null): LiBarRow[] {
  const values = options.map((_option, index) => Math.max(0, Number(counts[index]) || 0))
  const sum = values.reduce((acc, value) => acc + value, 0)
  const base = typeof total === 'number' && total > 0 ? Math.max(total, ...values) : sum
  const max = Math.max(0, ...values)
  // after reveal only the answer key turns green: the other bars keep their live colours (a poll has no key at all)
  const showCorrect = variant === 'report' ? correctIds.length > 0 : revealed && correctIds.length > 0
  return options.map((option, index) => {
    const correct = correctIds.indexOf(option.id) >= 0
    let tone: LiBarTone
    if (variant === 'report') {
      tone = correct ? 'correct' : 'report'
    } else if (showCorrect && correct) {
      tone = 'correct'
    } else if (!max) {
      tone = 'empty'
    } else {
      tone = values[index] === max ? 'leader' : 'other'
    }
    return {
      id: option.id,
      text: option.text,
      imageUrl: option.imageUrl || null,
      count: values[index],
      percent: liPercent(values[index], base),
      tone,
      correct: showCorrect && correct,
      mine: !!highlightId && highlightId === option.id,
    }
  })
}

let liOptionBarsSeq = 0

/**
 * One bar per option (screens spec §3.3, §3.5): label, "41% (14)", and a bar that eases to its new width. Live: the
 * leader dark blue, the rest light blue; after reveal the correct option green, the others keep their colours. Report: purple,
 * the correct option green with ✓. More than six options scroll.
 */
@Component({
  selector: 'sb-uic-li-option-bars',
  templateUrl: './li-option-bars.component.html',
  styleUrls: ['./li-option-bars.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiOptionBarsComponent implements OnChanges {
  @Input() options: LiOption[] = []
  /** lined up with options */
  @Input() counts: number[] = []
  /** respondents; percentages are of this */
  @Input() total: number | null = null
  @Input() correctIds: string[] = []
  @Input() revealed = false
  @Input() variant: 'live' | 'report' = 'live'
  /** the viewer's own choice */
  @Input() highlightId: string | null = null
  /** read out for the correct option */
  @Input() correctLabel = 'Correct answer'
  /** an image-only option's alt; {n} is its number */
  @Input() optionImageLabel = 'Option {n}'

  /** an option image's alt: its text, or "Option {n}" for an image-only option */
  imageAlt(text: string, index: number): string {
    return liOptionImageAlt(text, index, this.optionImageLabel)
  }


  rows: LiBarRow[] = []
  /** prefixes the label ids the bars' progressbars are named by */
  readonly uid = `li-bars-${++liOptionBarsSeq}`

  ngOnChanges(): void {
    this.rows = liBarRows(this.options || [], this.counts || [], this.total, this.correctIds || [], this.revealed,
      this.variant, this.highlightId)
  }

  trackById(_index: number, row: LiBarRow): string {
    return row.id
  }
}
