import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core'
import { LiPerson } from '../../models/li-play.model'
import { LI_PLAY_DEFAULT_LABELS, LiPlayLabels } from '../../tokens/li-play.tokens'

/** options: one card per option; verdict: graded multiple choice, ✓ Correct and ✕ Incorrect, live and completed */
export type LiRespondentGroupsMode = 'options' | 'verdict'

/** inline: names on one comma-separated line (the narrow live-play panel); grid: two columns of name-left,
 * letters-right cells, tinted in the group's colour (the wide Reports page) */
export type LiRespondentGroupsLayout = 'inline' | 'grid'

/** One person in a "Who responded" group */
export interface LiRespondentGroupRow {
  person: LiPerson
  /** "1 min ago"; '' without a time. Not shown on the cards or in the popup, which list names only */
  time: string
  /** verdict mode: the chosen options' letters, e.g. "A, C" */
  letters?: string
  /** verdict mode: true puts the row in Correct, false in Incorrect */
  verdict?: boolean | null
}

/** One card of the "Who responded" panel: an option (A, B, …), or the Correct / Incorrect group of a multiple choice */
export interface LiRespondentGroup {
  /** the option id, or 'correct' / 'incorrect' */
  id: string
  kind: 'option' | 'correct' | 'incorrect'
  /** option cards: A, B, … */
  letter?: string
  /** the option's text as plain text, or the group's label */
  text: string
  /** green: the correct option of a graded question, or the Correct group */
  correct: boolean
  count: number
  /** everyone in the group, newest first; the card shows the first LI_RESPONDENT_GROUP_SHOWN */
  rows: LiRespondentGroupRow[]
}

export type LiRespondentGroupsLabels = Pick<LiPlayLabels, 'correctAnswer' | 'moreRespondents' | 'respondentsCorrect'
  | 'respondentsIncorrect'>

/** names a card shows before "+N more" */
export const LI_RESPONDENT_GROUP_SHOWN = 5

/** cells the grid layout shows before "+N more": 5 rows of 2 */
export const LI_RESPONDENT_GROUP_GRID_SHOWN = 10

/** "A, C" → "A C": the grid and the popup show the letters with spaces, no commas or brackets */
export function liSpacedLetters(letters: string | undefined): string {
  return (letters || '').split(',').map(letter => letter.trim()).filter(Boolean).join(' ')
}

/**
 * The coordinator's "Who responded" cards for a choice question (screens spec, Who responded): per option a letter
 * badge, the option's text, the count, then the 5 newest names as one comma-separated line (no avatar, no time) and
 * "+N more", which emits more(group) for the host to open the full list. In verdict mode a "Correct answer: A + B"
 * line comes first and each name is followed by the letters that person chose, "Asha (A, C)". With layout="grid"
 * (Reports) each group lists its people in two columns instead: one tinted cell per person, the name on the left and
 * the letters on the right with spaces and no brackets, "Asha Rao   A C", the first 10 then "+N more". Every text is
 * shown as text, never as HTML.
 */
@Component({
  selector: 'sb-uic-li-respondent-groups',
  templateUrl: './li-respondent-groups.component.html',
  styleUrls: ['./li-respondent-groups.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiRespondentGroupsComponent {
  @Input() groups: LiRespondentGroup[] = []
  @Input() mode: LiRespondentGroupsMode = 'options'
  /** verdict mode: the correct options' letters, for the "Correct answer: A + B" line */
  @Input() answerKey: string[] = []
  @Input() labels: LiRespondentGroupsLabels = LI_PLAY_DEFAULT_LABELS
  @Input() layout: LiRespondentGroupsLayout = 'inline'

  @Output() more = new EventEmitter<LiRespondentGroup>()

  /** names or cells a group shows before "+N more" */
  get shown(): number {
    return this.layout === 'grid' ? LI_RESPONDENT_GROUP_GRID_SHOWN : LI_RESPONDENT_GROUP_SHOWN
  }

  moreText(group: LiRespondentGroup): string {
    return this.labels.moreRespondents.replace('{n}', String(group.rows.length - this.shown))
  }

  spacedLetters(row: LiRespondentGroupRow): string {
    return liSpacedLetters(row.letters)
  }

  trackByGroup(_index: number, group: LiRespondentGroup): string {
    return group.id
  }

  trackByRow(_index: number, row: LiRespondentGroupRow): string {
    return row.person.userId
  }
}
