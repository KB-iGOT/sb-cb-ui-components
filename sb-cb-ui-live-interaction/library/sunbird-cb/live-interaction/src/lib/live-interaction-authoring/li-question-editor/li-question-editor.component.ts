import { Component, ElementRef, EventEmitter, Inject, Input, OnInit, Optional, Output, Type, ViewChild } from '@angular/core'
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
 * One question card, an accordion panel. The header has the drag handle, the question's number (with its type and
 * text while collapsed) and delete. The body is as in the Figma: type (pill menu), Graded / Poll for choice types,
 * the question, then the answer options (choice types) or MAX Character (Open Ended, Word Cloud). Edits the question
 * it is given in place and emits changed after each edit; the form builder owns the list, its order and which card
 * is open.
 */
@Component({
  selector: 'sb-uic-li-question-editor',
  templateUrl: './li-question-editor.component.html',
  styleUrls: ['./li-question-editor.component.scss'],
  standalone: false,
})
export class LiQuestionEditorComponent implements OnInit {
  @Input() question!: LiQuestionDraft
  /** 0-based position, for labels */
  @Input() index = 0
  @Input() canDelete = true
  @Input() disabled = false
  /** shows the drag handle; the host makes the card a cdkDrag */
  @Input() canReorder = false
  @Input()
  set expanded(expanded: boolean) {
    this.isExpanded = expanded
    this.opened = this.opened || expanded
  }
  get expanded(): boolean {
    return this.isExpanded
  }
  @Output() changed = new EventEmitter<void>()
  @Output() remove = new EventEmitter<void>()
  /** the header was clicked */
  @Output() toggle = new EventEmitter<void>()
  /** arrow key on the drag handle: -1 up, 1 down */
  @Output() move = new EventEmitter<-1 | 1>()

  @ViewChild('header') header?: ElementRef<HTMLElement>
  @ViewChild('handle', { read: ElementRef }) handle?: ElementRef<HTMLElement>

  /**
   * the card has been open at least once. The body is made then, and afterwards only hidden, so collapsing keeps
   * the rich text editors and any image upload in progress
   */
  opened = false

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

  private isExpanded = true

  constructor(
    @Optional() @Inject(LI_RICH_TEXT_EDITOR) editor: Type<LiRichTextEditor> | null,
    @Optional() @Inject(LIVE_INTERACTION_CONFIG) config?: LiveInteractionConfig | null,
  ) {
    this.richText = !!editor
    this.showMaxWords = !!(config && config.maxWords)
  }

  /** a card whose host doesn't set expanded is open */
  ngOnInit() {
    this.opened = this.isExpanded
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
      ? this.visibleIssues.map(issue => questionIssueMessage(issue, this.question))
      : []
  }

  /** marks a collapsed card that still keeps the form from being added, worked on or not */
  get incomplete(): boolean {
    return this.visibleIssues.length > 0
  }

  /** the question on the collapsed card's one line */
  get summary(): string {
    const { text, imageUrl } = splitTextWithImage(this.question.text)
    if (text.trim()) {
      return text.trim()
    }
    return imageUrl || this.question.questionImageUrl ? 'Image question' : 'No question yet'
  }

  private get visibleIssues() {
    return questionIssues(this.question).filter(issue => issue !== 'maxWords' || this.showMaxWords)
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

  onMoveKey(event: Event, step: -1 | 1): void {
    event.preventDefault()
    this.move.emit(step)
    // moving the card in the page drops the focus
    setTimeout(() => this.handle?.nativeElement.focus())
  }

  /** scrolls only as far as needed to have the header, and the start of the body, in view */
  reveal(): void {
    this.header?.nativeElement.scrollIntoView?.({ block: 'nearest' })
  }

  markChanged(): void {
    this.question.touched = true
    this.changed.emit()
  }
}
