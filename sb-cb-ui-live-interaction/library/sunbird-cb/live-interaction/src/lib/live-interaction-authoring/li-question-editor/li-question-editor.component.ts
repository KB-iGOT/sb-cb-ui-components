import { Component, EventEmitter, Inject, Input, Optional, Output, Type } from '@angular/core'
import {
  LIVE_INTERACTION_CONFIG,
  LI_MAX_WORDS,
  LI_MIN_WORDS,
  LI_QUESTION_MODES,
  LI_WORDS_RANGE,
  LI_QUESTION_TYPES,
  LiveInteractionConfig,
  liMaxCharsLimit,
} from '../constants/live-interaction.constants'
import {
  LiQuestionDraft,
  changeQuestionType,
  hasRichContent,
  isChoiceType,
  questionIssueMessage,
  questionIssues,
  splitTextWithImage,
} from '../li-form-builder/li-form-draft'
import { LiQuestionMode, LiQuestionType } from '../../live-interaction-play/models/li-question.model'
import { LI_RICH_TEXT_EDITOR, LiRichTextEditor } from '../li-rich-text/li-rich-text.component'

let nextId = 1

/**
 * One question card, as in the Figma: type (pill menu), Graded / Poll for choice types, the question, then the
 * answer options (choice types) or MAX Character (Open Ended, Word Cloud). Edits the question it is given in
 * place and emits changed after each edit; the form builder owns the list.
 */
@Component({
  selector: 'sb-uic-li-question-editor',
  templateUrl: './li-question-editor.component.html',
  styleUrls: ['./li-question-editor.component.scss'],
  standalone: false,
})
export class LiQuestionEditorComponent {
  @Input() question!: LiQuestionDraft
  /** 0-based position, for labels */
  @Input() index = 0
  @Input() canDelete = true
  @Input() disabled = false
  @Output() changed = new EventEmitter<void>()
  @Output() remove = new EventEmitter<void>()

  readonly types = LI_QUESTION_TYPES
  readonly modes = LI_QUESTION_MODES
  /** unique per card, for radio names and label ids */
  readonly uid = `li-q-${nextId++}`
  /** the host gave its rich text editor; without it the question is a plain text input */
  readonly richText: boolean
  /** Word Cloud shows Max Words (LiveInteractionConfig.maxWords) */
  readonly showMaxWords: boolean
  readonly minWords = LI_MIN_WORDS
  readonly maxWordsLimit = LI_MAX_WORDS
  readonly wordsRange = LI_WORDS_RANGE

  constructor(
    @Optional() @Inject(LI_RICH_TEXT_EDITOR) editor: Type<LiRichTextEditor> | null,
    @Optional() @Inject(LIVE_INTERACTION_CONFIG) config?: LiveInteractionConfig | null,
  ) {
    this.richText = !!editor
    this.showMaxWords = !!(config && config.maxWords)
  }

  /** MAX Character's upper limit for the type: Open Ended 300, Word Cloud 20 per word */
  get maxCharsLimit(): number {
    return liMaxCharsLimit(this.question.type)
  }

  get isChoice(): boolean {
    return isChoiceType(this.question.type)
  }

  get typeLabel(): string {
    const type = this.types.find(item => item.value === this.question.type)
    return type ? type.label : ''
  }

  /** the question as typed; text saved as rich text earlier shows as its plain text */
  get questionText(): string {
    return splitTextWithImage(this.question.text).text
  }

  /** shown once the user has worked on the question */
  get issueMessages(): string[] {
    return this.question.touched
      ? questionIssues(this.question)
        .filter(issue => issue !== 'maxWords' || this.showMaxWords)
        .map(issue => questionIssueMessage(issue, this.question))
      : []
  }

  get textInvalid(): boolean {
    return this.question.touched && !hasRichContent(this.question.text)
  }

  get maxCharsInvalid(): boolean {
    return this.question.touched && questionIssues(this.question).includes('maxChars')
  }

  get maxWordsInvalid(): boolean {
    return this.question.touched && questionIssues(this.question).includes('maxWords')
  }

  onType(type: LiQuestionType): void {
    if (type !== this.question.type) {
      changeQuestionType(this.question, type)
      this.markChanged()
    }
  }

  onMode(mode: LiQuestionMode): void {
    this.question.mode = mode
    this.markChanged()
  }

  onText(text: string): void {
    this.question.text = text
    this.changed.emit()
  }

  onRichText(html: string): void {
    this.question.text = html
    this.markChanged()
  }

  onMaxChars(raw: string): void {
    const value = raw === '' ? null : Number(raw)
    this.question.maxChars = value === null || Number.isNaN(value) ? null : value
    this.markChanged()
  }

  onMaxWords(raw: string): void {
    const value = raw === '' ? null : Number(raw)
    this.question.maxWords = value === null || Number.isNaN(value) ? null : value
    this.markChanged()
  }

  markChanged(): void {
    this.question.touched = true
    this.changed.emit()
  }
}
