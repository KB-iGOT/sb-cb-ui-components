import { Component, Inject, OnDestroy, OnInit } from '@angular/core'
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog'
import { Subscription } from 'rxjs'
import { LI_DEFAULT_PAGE_SIZE, LI_QUESTION_MODES, LI_QUESTION_TYPES } from '../constants/live-interaction.constants'
import { LiFormSaved, LiOption, LiQuestion, LiReadResult, LiveInteractionFormSummary } from '../models/live-interaction.model'
import { LiImageZoomService } from '../services/li-image-zoom.service'
import { LiveInteractionService } from '../services/live-interaction.service'

export interface LiPickerDialogData {
  /** how many forms can still be attached to the session */
  remainingSlots: number
  /** forms the session already has; marked in the list */
  attachedGroupIds?: string[]
  /** the session Use Interaction attaches a form to */
  target: { programId: string, sessionId: string, batchId?: string | null }
}

/** A form's questions, read when its row is first expanded */
export interface LiPickerFormDetails {
  loading: boolean
  error: string
  form: LiReadResult | null
}

/**
 * - edit: open the builder on a copy of that form, to change; Create saves it as a new form.
 * - used: Use Interaction; attach that form as it is (its groupId, with the session it belongs to). No copy is made.
 * - createNew: open an empty builder.
 */
export type LiPickerDialogResult =
  | { action: 'edit', form: LiveInteractionFormSummary, read: LiReadResult }
  | { action: 'used', saved: LiFormSaved }
  | { action: 'createNew' }
  | undefined

/**
 * The "Live Interaction" dialog for Use Existing (spec §3.6): the forms, a page at a time from search with no
 * organisation or created-by filter. Expanding a row reads that form (read API) and shows each question with its
 * options. Edit Interaction opens the builder on a copy; Use Interaction attaches the form itself (its groupId and
 * source session), with no copy API call. A form the session already has is view-only: its row reads View and has
 * neither action (it is edited from the session's own resource row).
 */
@Component({
  selector: 'sb-uic-li-forms-picker-dialog',
  templateUrl: './li-forms-picker-dialog.component.html',
  styleUrls: ['./li-forms-picker-dialog.component.scss'],
  standalone: false,
})
export class LiFormsPickerDialogComponent implements OnInit, OnDestroy {
  readonly pageSize = LI_DEFAULT_PAGE_SIZE

  page = 0
  totalCount = 0
  items: LiveInteractionFormSummary[] = []
  loading = false
  loadError = ''
  expandedGroupId: string | null = null
  /** each form read once, by groupId; a failed read is tried again on Retry */
  details = new Map<string, LiPickerFormDetails>()

  private searchSub: Subscription | null = null
  private readSubs: Subscription[] = []
  private attached: Set<string>

  constructor(
    private dialogRef: MatDialogRef<LiFormsPickerDialogComponent, LiPickerDialogResult>,
    @Inject(MAT_DIALOG_DATA) public data: LiPickerDialogData,
    private liveInteractionService: LiveInteractionService,
    private imageZoom: LiImageZoomService,
  ) {
    this.attached = new Set((data && data.attachedGroupIds) || [])
  }

  ngOnInit(): void {
    this.search()
  }

  ngOnDestroy(): void {
    if (this.searchSub) {
      this.searchSub.unsubscribe()
    }
    this.imageZoom.hideHover()
    this.imageZoom.close()
    this.readSubs.forEach(sub => sub.unsubscribe())
  }

  get pageCount(): number {
    return Math.ceil(this.totalCount / this.pageSize)
  }

  /** page numbers to show, 0-based, with null for a gap: 0 1 2 … 9 */
  get pages(): (number | null)[] {
    const count = this.pageCount
    if (count <= 7) {
      return Array.from({ length: count }, (_, i) => i)
    }
    const around = [this.page - 1, this.page, this.page + 1].filter(p => p > 0 && p < count - 1)
    const pages: (number | null)[] = [0]
    if (around[0] > 1) {
      pages.push(null)
    }
    pages.push(...around)
    if (around[around.length - 1] < count - 2) {
      pages.push(null)
    }
    pages.push(count - 1)
    return pages
  }

  goTo(page: number): void {
    if (page >= 0 && page < this.pageCount && page !== this.page) {
      this.page = page
      this.search()
    }
  }

  search(): void {
    if (this.searchSub) {
      this.searchSub.unsubscribe()
    }
    this.loading = true
    this.loadError = ''
    this.expandedGroupId = null
    this.searchSub = this.liveInteractionService
      .searchGroups({ page: this.page, limit: this.pageSize })
      .subscribe({
        next: result => {
          this.loading = false
          this.items = result.items
          this.totalCount = result.totalCount
        },
        error: () => {
          this.loading = false
          this.items = []
          this.loadError = 'Couldn\'t load the forms. Please try again.'
        },
      })
  }

  isAttached(form: LiveInteractionFormSummary): boolean {
    return this.attached.has(form.groupId)
  }

  toggleExpanded(form: LiveInteractionFormSummary): void {
    this.expandedGroupId = this.expandedGroupId === form.groupId ? null : form.groupId
    const known = this.details.get(form.groupId)
    if (this.expandedGroupId && (!known || known.error)) {
      this.readDetails(form)
    }
  }

  /** Reads the form's questions for its expanded row */
  readDetails(form: LiveInteractionFormSummary): void {
    const details: LiPickerFormDetails = { loading: true, error: '', form: null }
    this.details.set(form.groupId, details)
    this.readSubs.push(this.liveInteractionService.readGroup(form.programId, form.groupId, form.sessionId || null).subscribe({
      next: result => {
        details.loading = false
        details.form = result
      },
      error: () => {
        details.loading = false
        details.error = 'Couldn\'t load this form\'s questions.'
      },
    }))
  }

  /** e.g. 'Single Choice · Graded', 'Word Cloud' */
  questionLabel(question: LiQuestion): string {
    const type = LI_QUESTION_TYPES.find(item => item.value === question.type)
    const mode = (question.type === 'SINGLE' || question.type === 'MULTI')
      ? LI_QUESTION_MODES.find(item => item.value === (question.mode || 'GRADED'))
      : undefined
    return [type ? type.label : question.type, mode ? mode.label : ''].filter(Boolean).join(' · ')
  }

  /** An image in a question or option (its own, or inside the rich text): a bigger view beside it */
  onImageOver(event: Event): void {
    const image = imageOf(event)
    if (image) {
      this.imageZoom.showHover(image)
    }
  }

  onImageOut(event: Event): void {
    if (imageOf(event)) {
      this.imageZoom.hideHover()
    }
  }

  /** Clicking an image opens it in full; the list scrolling moves the image from under its preview */
  onImageClick(event: Event): void {
    const image = imageOf(event)
    if (image) {
      event.preventDefault()
      this.imageZoom.open(image)
    }
  }

  onQuestionsScroll(): void {
    this.imageZoom.hideHover()
  }

  /** a choice question's correct options; none for a poll */
  isCorrect(question: LiQuestion, option: LiOption): boolean {
    return question.mode !== 'POLL' && (question.correctOptionIds || []).indexOf(option.id) >= 0
  }

  /** Edit Interaction: the builder opens on a copy, so the form itself is never changed */
  edit(form: LiveInteractionFormSummary, read: LiReadResult): void {
    if (this.isAttached(form)) {
      return
    }
    this.dialogRef.close({ action: 'edit', form, read })
  }

  /**
   * Use Interaction: the form is attached to the session as it is. Nothing is copied: the session refers to the
   * form's groupId and the session that owns it (sourceSessionId).
   */
  useTemplate(form: LiveInteractionFormSummary, read: LiReadResult): void {
    const target = this.data && this.data.target
    if (!target || this.isAttached(form)) {
      return
    }
    const saved: LiFormSaved = {
      action: 'used',
      groupId: read.groupId || form.groupId,
      programId: read.programId || form.programId,
      sessionId: target.sessionId,
      batchId: target.batchId || null,
      title: read.title || form.title || '',
      questionCount: read.questionCount,
      updatedOn: read.updatedOn || '',
      sourceSessionId: read.sessionId || form.sessionId || null,
    }
    this.dialogRef.close({ saved, action: 'used' })
  }

  createNew(): void {
    this.dialogRef.close({ action: 'createNew' })
  }

  close(): void {
    this.dialogRef.close(undefined)
  }

  trackByGroup(_index: number, form: LiveInteractionFormSummary): string {
    return form.groupId
  }

  trackByIndex(index: number): number {
    return index
  }
}

function imageOf(event: Event): HTMLImageElement | null {
  const target = event.target as HTMLElement | null
  return target && target.tagName === 'IMG' ? target as HTMLImageElement : null
}
