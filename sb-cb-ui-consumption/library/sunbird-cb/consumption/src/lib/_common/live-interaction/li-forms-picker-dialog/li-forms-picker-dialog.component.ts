import { Component, Inject, OnDestroy, OnInit } from '@angular/core'
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog'
import { Subscription } from 'rxjs'
import { LI_DEFAULT_PAGE_SIZE, LI_QUESTION_MODES, LI_QUESTION_TYPES } from '../constants/live-interaction.constants'
import { LiCopyTitleDialogComponent, LiCopyTitleDialogData } from '../li-copy-title-dialog/li-copy-title-dialog.component'
import { LiFormSaved, LiOption, LiQuestion, LiReadResult, LiveInteractionFormSummary } from '../models/live-interaction.model'
import { LiveInteractionService } from '../services/live-interaction.service'

export interface LiPickerDialogData {
  /** how many forms can still be attached to the session */
  remainingSlots: number
  /** forms the session already has; marked in the list */
  attachedGroupIds?: string[]
  /** the session a form is copied into by Use Interaction */
  target: { programId: string, sessionId: string, batchId?: string | null }
  /** the copy's title rules in Title Change, as the builder's */
  titleMinLength?: number
  titleMaxLength?: number
  titlePattern?: RegExp | string | null
  titlePatternError?: string | null
}

/** A form's questions, read when its row is first expanded */
export interface LiPickerFormDetails {
  loading: boolean
  error: string
  form: LiReadResult | null
}

/**
 * - edit: open the builder on a copy of that form, to change; Create saves it as a new form.
 * - copied: Use Interaction copied the form into the session (Title Change, then the copy API); attach the new form.
 * - createNew: open an empty builder.
 */
export type LiPickerDialogResult =
  | { action: 'edit', form: LiveInteractionFormSummary, read: LiReadResult }
  | { action: 'copied', saved: LiFormSaved }
  | { action: 'createNew' }
  | undefined

/**
 * The "Live Interaction" dialog for Use Existing (spec §3.6): the forms, a page at a time from search with no
 * organisation or created-by filter. Expanding a row reads that form (read API) and shows each question with its
 * options. Edit Interaction opens the builder on a copy; Use Interaction asks for the copy's title (Title Change) and
 * copies it into the session (copy API).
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
  /** Title Change is open */
  private titleSub: Subscription | null = null
  private readSubs: Subscription[] = []
  private attached: Set<string>

  constructor(
    private dialogRef: MatDialogRef<LiFormsPickerDialogComponent, LiPickerDialogResult>,
    @Inject(MAT_DIALOG_DATA) public data: LiPickerDialogData,
    private liveInteractionService: LiveInteractionService,
    private dialog: MatDialog,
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
    if (this.titleSub) {
      this.titleSub.unsubscribe()
    }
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

  /** a choice question's correct options; none for a poll */
  isCorrect(question: LiQuestion, option: LiOption): boolean {
    return question.mode !== 'POLL' && (question.correctOptionIds || []).indexOf(option.id) >= 0
  }

  /** Edit Interaction: the builder opens on a copy, so the form itself is never changed */
  edit(form: LiveInteractionFormSummary, read: LiReadResult): void {
    this.dialogRef.close({ action: 'edit', form, read })
  }

  /** Use Interaction: Title Change names the copy and makes it; then this dialog closes with the new form */
  useTemplate(form: LiveInteractionFormSummary, read: LiReadResult): void {
    const target = this.data && this.data.target
    if (this.titleSub || !target) {
      return
    }
    const data: LiCopyTitleDialogData = {
      copy: {
        programId: read.programId || form.programId,
        sessionId: read.sessionId || form.sessionId,
        groupId: read.groupId || form.groupId,
        target: { programId: target.programId, sessionId: target.sessionId, batchId: target.batchId || null },
      },
      title: read.title || form.title || '',
      titleMinLength: this.data.titleMinLength,
      titleMaxLength: this.data.titleMaxLength,
      titlePattern: this.data.titlePattern,
      titlePatternError: this.data.titlePatternError,
    }
    const ref = this.dialog.open<LiCopyTitleDialogComponent, LiCopyTitleDialogData, LiFormSaved | undefined>(
      LiCopyTitleDialogComponent,
      { data, width: '480px', maxWidth: '95vw', panelClass: 'sb-uic-li-picker-panel' },
    )
    this.titleSub = ref.afterClosed().subscribe(saved => {
      this.titleSub = null
      if (saved) {
        this.dialogRef.close({ saved, action: 'copied' })
      }
    })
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
