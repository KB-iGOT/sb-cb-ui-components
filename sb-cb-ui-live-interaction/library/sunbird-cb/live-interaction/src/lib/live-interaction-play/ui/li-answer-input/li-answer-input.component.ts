import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core'
import { LiAnswerValue } from '../../models/li-learner.model'
import { LiPlayQuestion } from '../../models/li-play.model'
import { LiOption } from '../../models/li-question.model'
import { liAnswerValid } from '../../services/li-learner-screen'
import { LI_MAX_CHARS_LIMIT, liMaxWords, liOptionImageAlt } from '../../services/rts-adapter'
import { LI_PLAY_DEFAULT_LABELS, LiPlayLabels } from '../../tokens/li-play.tokens'

export type LiAnswerInputLabels = Pick<LiPlayLabels,
  'answerPickOne' | 'answerPickMany' | 'answerTextPlaceholder' | 'answerCharCount' | 'answerWordPlaceholder'
  | 'answerAddWord' | 'answerRemoveWord' | 'answerWordsHint' | 'answerWordHintOne' | 'answerSubmit' | 'answerSending' | 'answerYours'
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
 * Multiple choice, a textarea with a counter for Open-ended, and 1 to 3 word chips for Word cloud. Submit sends at
 * once. Many options scroll inside a fixed area. In review it shows the learner's answer read-only and, once the
 * answer key is revealed, marks the correct options and a wrong pick.
 *
 * The form resets when the push changes (pushId), so the same question pushed again starts empty.
 */
@Component({
  selector: 'sb-uic-li-answer-input',
  templateUrl: './li-answer-input.component.html',
  styleUrls: ['./li-answer-input.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LiAnswerInputComponent implements OnChanges {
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
  words: string[] = []
  draft = ''

  private formKey = ''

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

  /** Word cloud: the question's words per answer, 1 to 3 (3 when it does not say) */
  get maxWords(): number {
    return liMaxWords(this.question)
  }

  /** under the word field: how many words, and how long each */
  get wordsHint(): string {
    const hint = this.maxWords === 1 ? this.labels.answerWordHintOne : this.labels.answerWordsHint
    return hint.replace('{n}', String(this.maxWords))
      .replace('{max}', String(this.maxChars || LI_MAX_CHARS_LIMIT.WORD_CLOUD))
  }

  get locked(): boolean {
    return this.disabled || this.sending || this.mode === 'review'
  }

  /** what Submit would send: the field of the question's type (a typed word not yet added counts) */
  get answer(): LiAnswerValue {
    switch (this.type) {
      case 'SINGLE':
      case 'MULTI':
        return { choice: this.selected.slice() }
      case 'WORD_CLOUD': {
        const pending = this.draft.trim()
        const words = pending && this.words.length < this.maxWords && !this.hasWord(pending) ? [...this.words, pending] : this.words
        return { words: words.slice() }
      }
      case 'TEXT':
        return { text: this.text }
      default:
        return {}
    }
  }

  get canSubmit(): boolean {
    return this.mode === 'answer' && !this.disabled && !this.sending && liAnswerValid(this.question, this.answer)
  }

  /** three words already */
  get wordsFull(): boolean {
    return this.words.length >= this.maxWords
  }

  get canAddWord(): boolean {
    const word = this.draft.trim()
    return !this.locked && !!word && this.words.length < this.maxWords && !this.hasWord(word)
      && (!this.maxChars || word.length <= this.maxChars)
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
      // a comma (or a pasted line break) ends a word, as Enter does
      if (/[,\n]/.test(value)) {
        this.draft = value.replace(/[,\n]/g, '')
        this.addWord()
        return
      }
      this.draft = value
    }
  }

  /** Enter adds the typed word; Backspace on an empty field takes the last one back */
  onDraftKey(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault()
      this.addWord()
    } else if (event.key === 'Backspace' && !this.draft && this.words.length && !this.locked) {
      this.draft = this.words[this.words.length - 1]
      this.words = this.words.slice(0, -1)
    }
  }

  addWord(): void {
    if (this.canAddWord) {
      this.words = [...this.words, this.draft.trim()]
      this.draft = ''
    }
  }

  removeWord(index: number): void {
    if (!this.locked) {
      this.words = this.words.filter((_word, at) => at !== index)
    }
  }

  /** an option image's alt: its text, or "Option {n}" for an image-only option */
  imageAlt(text: string, index: number): string {
    return liOptionImageAlt(text, index, this.labels.optionImageAlt)
  }

  removeLabel(word: string): string {
    return this.labels.answerRemoveWord.replace('{word}', word)
  }

  submit(): void {
    if (this.canSubmit) {
      this.submitted.emit(this.answer)
    }
  }

  trackByOption(_index: number, view: LiAnswerOptionView | LiOption): string {
    return 'option' in view ? view.option.id : view.id
  }

  private hasWord(word: string): boolean {
    const lower = word.toLowerCase()
    return this.words.some(item => item.toLowerCase() === lower)
  }

  private keyOf(): string {
    const question = this.question
    return question ? `${this.pushId || ''}|${question.index}|${question.questionId}|${question.type}` : ''
  }

  private clear(): void {
    this.selected = []
    this.text = ''
    this.words = []
    this.draft = ''
  }
}
