import { Component, HostListener, Input, OnDestroy } from '@angular/core'
import { LI_QUESTION_MODES, LI_QUESTION_TYPES } from '../constants/live-interaction.constants'
import { LiOption, LiQuestion } from '../../live-interaction-play/models/li-question.model'
import { LiImageZoomService } from '../../live-interaction-play/services/li-image-zoom.service'

/**
 * A form's questions, read-only: each with its type, image and options, the correct ones checked (none for a poll).
 * Images open bigger on hover and in full on click. The host scrolls when its parent gives it a height.
 * Used by the Use Existing picker and the view dialog.
 */
@Component({
  selector: 'sb-uic-li-form-questions',
  templateUrl: './li-form-questions.component.html',
  styleUrls: ['./li-form-questions.component.scss'],
  standalone: false,
})
export class LiFormQuestionsComponent implements OnDestroy {
  @Input() questions: LiQuestion[] | null = []

  constructor(private imageZoom: LiImageZoomService) { }

  ngOnDestroy(): void {
    this.imageZoom.hideHover()
  }

  /** e.g. 'Single Choice · Graded', 'Word Cloud' */
  questionLabel(question: LiQuestion): string {
    const type = LI_QUESTION_TYPES.find(item => item.value === question.type)
    const mode = (question.type === 'SINGLE' || question.type === 'MULTI')
      ? LI_QUESTION_MODES.find(item => item.value === (question.mode || 'GRADED'))
      : undefined
    return [type ? type.label : question.type, mode ? mode.label : ''].filter(Boolean).join(' · ')
  }

  /** a choice question's correct options; none for a poll */
  isCorrect(question: LiQuestion, option: LiOption): boolean {
    return question.mode !== 'POLL' && (question.correctOptionIds || []).indexOf(option.id) >= 0
  }

  /** An image in a question or option (its own, or inside the rich text): a bigger view beside it */
  @HostListener('mouseover', ['$event'])
  onImageOver(event: Event): void {
    const image = imageOf(event)
    if (image) {
      this.imageZoom.showHover(image)
    }
  }

  @HostListener('mouseout', ['$event'])
  onImageOut(event: Event): void {
    if (imageOf(event)) {
      this.imageZoom.hideHover()
    }
  }

  /** Clicking an image opens it in full */
  @HostListener('click', ['$event'])
  onImageClick(event: Event): void {
    const image = imageOf(event)
    if (image) {
      event.preventDefault()
      this.imageZoom.open(image)
    }
  }

  /** the list scrolling moves the image from under its preview */
  @HostListener('scroll')
  onScroll(): void {
    this.imageZoom.hideHover()
  }

  trackByIndex(index: number): number {
    return index
  }
}

function imageOf(event: Event): HTMLImageElement | null {
  const target = event.target as HTMLElement | null
  return target && target.tagName === 'IMG' ? target as HTMLImageElement : null
}
