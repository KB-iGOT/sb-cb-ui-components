import { Component, EventEmitter, Inject, Input, Optional, Output, Type } from '@angular/core'
import { LI_MAX_OPTIONS, LI_MIN_OPTIONS } from '../constants/live-interaction.constants'
import {
  LiQuestionDraft,
  LiTextWithImage,
  duplicateOptionIds,
  hasRichContent,
  joinTextWithImage,
  nextOptionId,
  splitTextWithImage,
} from '../li-form-builder/li-form-draft'
import { LiOption } from '../../live-interaction-play/models/li-question.model'
import { LI_IMAGE_TYPES, LiImageUploadService } from '../services/li-image-upload.service'
import { LI_RICH_TEXT_EDITOR, LiRichTextEditor } from '../li-rich-text/li-rich-text.component'

let nextListId = 1

/**
 * The Answer Options of a choice question, as in the Figma: per option the text, upload image (⬆), delete,
 * and + on the last row; with Graded, a checkbox before each option marks the correct answer(s).
 * Edits the question it is given in place and emits changed after each edit.
 */
@Component({
  selector: 'sb-uic-li-option-list',
  templateUrl: './li-option-list.component.html',
  styleUrls: ['./li-option-list.component.scss'],
  standalone: false,
})
export class LiOptionListComponent {
  @Input() question!: LiQuestionDraft
  @Input() disabled = false
  /** marks empty options as errors */
  @Input() showErrors = false
  @Output() changed = new EventEmitter<void>()

  readonly maxOptions = LI_MAX_OPTIONS
  /** the radio group name for Single Choice, unique per question */
  readonly radioName = `li-correct-${nextListId++}`
  readonly imageAccept = LI_IMAGE_TYPES.join(',')

  /** option id → what is uploading or why it failed */
  uploading = new Set<string>()
  uploadErrors = new Map<string, string>()
  /** option id → the text as typed; read from the stored value once, so typing never round-trips through it */
  private texts = new Map<string, string>()

  /** the host gave its rich text editor: options use it (images come from its toolbar) instead of a text input and ⬆ */
  readonly richText: boolean

  constructor(
    private imageUpload: LiImageUploadService,
    @Optional() @Inject(LI_RICH_TEXT_EDITOR) editor?: Type<LiRichTextEditor> | null,
  ) {
    this.richText = !!editor
  }

  /** Single Choice marks its one correct answer with radios; Multiple Choice with checkboxes */
  get single(): boolean {
    return this.question.type === 'SINGLE'
  }

  get graded(): boolean {
    return this.question.mode === 'GRADED'
  }

  get canAdd(): boolean {
    return !this.disabled && this.question.options.length < LI_MAX_OPTIONS
  }

  get canRemove(): boolean {
    return !this.disabled && this.question.options.length > LI_MIN_OPTIONS
  }

  parts(option: LiOption): LiTextWithImage {
    return splitTextWithImage(option.text)
  }

  textOf(option: LiOption): string {
    if (!this.texts.has(option.id)) {
      this.texts.set(option.id, this.parts(option).text)
    }
    return this.texts.get(option.id) as string
  }

  imageOf(option: LiOption): string {
    return this.parts(option).imageUrl
  }

  isCorrect(option: LiOption): boolean {
    return this.question.correctOptionIds.includes(option.id)
  }

  isEmpty(option: LiOption): boolean {
    return !hasRichContent(option.text)
  }

  /** the option repeats an earlier one of this question */
  isDuplicate(option: LiOption): boolean {
    return duplicateOptionIds(this.question.options).has(option.id)
  }

  /** shown as an error: empty, or the same as an earlier option */
  isInvalid(option: LiOption): boolean {
    return this.showErrors && (this.isEmpty(option) || this.isDuplicate(option))
  }

  /** Single Choice keeps one correct option, so marking one clears the other */
  toggleCorrect(option: LiOption, checked: boolean): void {
    const others = this.question.correctOptionIds.filter(id => id !== option.id)
    if (this.question.type === 'SINGLE') {
      this.question.correctOptionIds = checked ? [option.id] : []
    } else {
      this.question.correctOptionIds = checked ? [...others, option.id] : others
    }
    this.changed.emit()
  }

  onRichText(option: LiOption, html: string): void {
    option.text = html
    this.changed.emit()
  }

  onText(option: LiOption, text: string): void {
    this.texts.set(option.id, text)
    option.text = joinTextWithImage(text, this.imageOf(option))
    this.changed.emit()
  }

  async onImagePicked(option: LiOption, input: HTMLInputElement): Promise<void> {
    const file = input.files && input.files[0]
    input.value = ''
    if (!file || this.disabled) {
      return
    }
    const reason = this.imageUpload.check(file)
    if (reason) {
      this.uploadErrors.set(option.id, reason)
      return
    }
    this.uploadErrors.delete(option.id)
    this.uploading.add(option.id)
    try {
      const url = await this.imageUpload.upload(file)
      option.text = joinTextWithImage(this.textOf(option), url)
      this.changed.emit()
    } catch (_error) {
      this.uploadErrors.set(option.id, 'Couldn\'t upload the image. Please try again.')
    } finally {
      this.uploading.delete(option.id)
    }
  }

  removeImage(option: LiOption): void {
    option.text = this.textOf(option)
    this.changed.emit()
  }

  addOption(): void {
    if (!this.canAdd) {
      return
    }
    this.question.options.push({ id: nextOptionId(this.question.options), text: '' })
    this.changed.emit()
  }

  removeOption(index: number): void {
    if (!this.canRemove) {
      return
    }
    const [removed] = this.question.options.splice(index, 1)
    this.question.correctOptionIds = this.question.correctOptionIds.filter(id => id !== removed.id)
    this.uploadErrors.delete(removed.id)
    this.texts.delete(removed.id)
    this.changed.emit()
  }

  trackById(_index: number, option: LiOption): string {
    return option.id
  }
}
