import {
  ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, OnChanges, OnDestroy, Output, SimpleChanges,
} from '@angular/core'
import { LiAnswerValue } from '../../models/li-learner.model'
import { LiPlayQuestion } from '../../models/li-play.model'
import { LiOption } from '../../models/li-question.model'
import { LiImageZoomService } from '../../services/li-image-zoom.service'
import { liAnswerValid } from '../../services/li-learner-screen'
import { liOptionImageAlt } from '../../services/rts-adapter'
import { LI_MAX_CHARS_LIMIT } from '../../../live-interaction-authoring/constants/live-interaction.constants'
import { LI_PLAY_DEFAULT_LABELS, LiPlayLabels } from '../../tokens/li-play.tokens'

export type LiAnswerInputLabels = Pick<LiPlayLabels,
  'answerPickOne' | 'answerPickMany' | 'answerTextPlaceholder' | 'answerCharCount' | 'answerWordPlaceholder'
  | 'answerWordNoSpaces' | 'answerWordHintOne' | 'answerSubmit' | 'answerSending' | 'answerYours'
  | 'answerNotCorrect' | 'correctAnswer' | 'optionImageAlt'>

/** 'answer': the form; 'review': the learner's answer, read-only (recorded, results, revealed) */
export type LiAnswerInputMode = 'answer' | 'review'

/** How an option shows in review */
export interface LiAnswerOptionView {
  option: LiOption
  mine: boolean
  correct: boolean
  /** mine, and the answer key says otherwise */
  wrong: boolean
}


let nextId = 0

/**
 * The learner's answer form (learner spec §3.3, "Question open"): radio buttons for Single choice, checkboxes for
 * Multiple choice, a textarea with a counter for Open-ended, and one field for Word cloud: exactly one word, no
 * spaces (a space shows an error and keeps Submit off). Submit, or Enter in the word field, sends at once. Many
 * options scroll inside a fixed area. In review it shows the learner's answer read-only and, once the
 * answer key is revealed, marks the correct options and a wrong pick.
 *
 * The form resets when the push changes (pushId), so the same question pushed again starts empty.
 *
 * Option images (the option's image and any image in its text) show at a fixed small size: hovering one shows a
 * bigger preview beside it, and clicking one opens it full view, as in the creation portal's question list. The
 * click opens the image only; it does not pick the option.
 */
@Component({
  selector: 'sb-uic-li-answer-input',
  templateUrl: './li-answer-input.component.html',
  styleUrls: ['./li-answer-input.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiAnswerInputComponent implements OnChanges, OnDestroy {
  @Input() question: LiPlayQuestion | null = null
  /** the push being answered; a new one empties the form */
  @Input() pushId: string | null = null
  @Input() mode: LiAnswerInputMode = 'answer'
  /** the form is off (paused, closed) */
  @Input() disabled = false
  /** the answer is on its way */
  @Input() sending = false
  /** review: the learner's answer */
  @Input() value: LiAnswerValue | null = null
  /** review, after the reveal: the correct option ids */
  @Input() correctIds: string[] | null = null
  @Input() labels: LiAnswerInputLabels = LI_PLAY_DEFAULT_LABELS
  /** the button's text instead of answerSubmit, e.g. "Retry submit" or "Waiting for connection…" */
  @Input() submitLabel: string | null = null

  @Output() readonly submitted = new EventEmitter<LiAnswerValue>()

  /** unique per instance, for the radio group name and the ids */
  readonly uid = `li-answer-${nextId += 1}`

  selected: string[] = []
  text = ''
  /** Word cloud: the typed word, as typed */
  draft = ''

  private formKey = ''

  constructor(private readonly zoom: LiImageZoomService) { }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['question'] || changes['pushId']) {
      const key = this.keyOf()
      if (key !== this.formKey) {
        this.formKey = key
        this.clear()
      }
    }
  }

  get type(): string {
    return this.question ? this.question.type : ''
  }

  get isChoice(): boolean {
    return this.type === 'SINGLE' || this.type === 'MULTI'
  }

  get maxChars(): number | null {
    return this.question && this.question.maxChars ? this.question.maxChars : null
  }

  /** under the word field: one word, how long */
  get wordsHint(): string {
    return this.labels.answerWordHintOne.replace('{max}', String(this.maxChars || LI_MAX_CHARS_LIMIT.WORD_CLOUD))
  }

  /** Word cloud: the typed answer has a space (or any blank) in it */
  get wordError(): string | null {
    return /\s/.test(this.draft) ? this.labels.answerWordNoSpaces : null
  }

  get locked(): boolean {
    return this.disabled || this.sending || this.mode === 'review'
  }

  /** what Submit would send: the field of the question's type */
  get answer(): LiAnswerValue {
    switch (this.type) {
      case 'SINGLE':
      case 'MULTI':
        return { choice: this.selected.slice() }
      case 'WORD_CLOUD':
        return { words: this.draft ? [this.draft] : [] }
      case 'TEXT':
        return { text: this.text }
      default:
        return {}
    }
  }

  get canSubmit(): boolean {
    return this.mode === 'answer' && !this.disabled && !this.sending && liAnswerValid(this.question, this.answer)
  }

  get charCount(): string {
    return this.labels.answerCharCount
      .replace('{n}', String(this.text.length))
      .replace('{max}', String(this.maxChars || ''))
  }

  /** review: each option with whether it was mine, correct, or a wrong pick */
  get optionViews(): LiAnswerOptionView[] {
    const mine = this.value && this.value.choice ? this.value.choice : []
    const correct = this.correctIds || []
    const revealed = correct.length > 0
    return (this.question ? this.question.options : []).map(option => {
      const isMine = mine.indexOf(option.id) >= 0
      const isCorrect = correct.indexOf(option.id) >= 0
      return { option, mine: isMine, correct: isCorrect, wrong: revealed && isMine && !isCorrect }
    })
  }

  /** review: the learner's words, or their text */
  get reviewWords(): string[] {
    return this.value && this.value.words ? this.value.words : []
  }

  get reviewText(): string {
    return this.value && typeof this.value.text === 'string' ? this.value.text : ''
  }

  isSelected(id: string): boolean {
    return this.selected.indexOf(id) >= 0
  }

  pick(id: string): void {
    if (!this.locked) {
      this.selected = [id]
    }
  }

  toggle(id: string): void {
    if (this.locked) {
      return
    }
    this.selected = this.isSelected(id) ? this.selected.filter(item => item !== id) : [...this.selected, id]
  }

  setText(value: string): void {
    if (!this.locked) {
      this.text = this.maxChars ? value.slice(0, this.maxChars) : value
    }
  }

  setDraft(value: string): void {
    if (!this.locked) {
      this.draft = this.maxChars ? value.slice(0, this.maxChars) : value
    }
  }

  ngOnDestroy(): void {
    this.zoom.hideHover()
  }

  @HostListener('mouseover', ['$event'])
  onImageOver(event: Event): void {
    const image = imageOf(event)
    if (image) {
      this.zoom.showHover(image)
    }
  }

  @HostListener('mouseout', ['$event'])
  onImageOut(event: Event): void {
    if (imageOf(event)) {
      this.zoom.hideHover()
    }
  }

  /** an image opens full view; preventDefault keeps its option's label from picking the option */
  @HostListener('click', ['$event'])
  onImageClick(event: Event): void {
    const image = imageOf(event)
    if (image) {
      event.preventDefault()
      event.stopPropagation()
      this.zoom.open(image)
    }
  }

  /** the options scroll: the preview would stay where the image was */
  onOptionsScroll(): void {
    this.zoom.hideHover()
  }

  /** Enter in the word field submits a valid word */
  onDraftKey(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault()
      this.submit()
    }
  }

  /** an option image's alt: its text, or "Option {n}" for an image-only option */
  imageAlt(text: string, index: number): string {
    return liOptionImageAlt(text, index, this.labels.optionImageAlt)
  }

  submit(): void {
    if (this.canSubmit) {
      this.submitted.emit(this.answer)
    }
  }

  trackByOption(_index: number, view: LiAnswerOptionView | LiOption): string {
    return 'option' in view ? view.option.id : view.id
  }

  private keyOf(): string {
    const question = this.question
    return question ? `${this.pushId || ''}|${question.index}|${question.questionId}|${question.type}` : ''
  }

  private clear(): void {
    this.selected = []
    this.text = ''
    this.draft = ''
  }
}

function imageOf(event: Event): HTMLImageElement | null {
  const target = event.target as HTMLElement | null
  return target && target.tagName === 'IMG' ? target as HTMLImageElement : null
}
