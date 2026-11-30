import { Component, Inject, OnDestroy, OnInit, Optional } from '@angular/core'
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog'
import { Subscription } from 'rxjs'
import {
  LI_DEFAULT_PAGE_SIZE,
  LI_FILTER_MY_ORG,
  LIVE_INTERACTION_CONFIG,
  LiveInteractionConfig,
} from '../constants/live-interaction.constants'
import { LiveInteractionFormSummary } from '../models/live-interaction.model'
import { LiveInteractionService } from '../services/live-interaction.service'

export interface LiPickerDialogData {
  /** how many forms can still be attached to the session */
  remainingSlots: number
  /** forms the session already has; shown but not selectable */
  attachedGroupIds?: string[]
}

export type LiPickerDialogResult =
  | { action: 'done', forms: LiveInteractionFormSummary[] }
  | { action: 'createNew' }
  | undefined

/**
 * "Audience Connect Forms": pick existing Live Interaction forms to attach (spec §3.6). Server-side search and
 * pagination; selection capped at the session's free slots. Edit Form, Use as Template and the question preview
 * need the read API (Q2) and come with it.
 */
@Component({
  selector: 'sb-uic-li-forms-picker-dialog',
  templateUrl: './li-forms-picker-dialog.component.html',
  styleUrls: ['./li-forms-picker-dialog.component.scss'],
  standalone: false,
})
export class LiFormsPickerDialogComponent implements OnInit, OnDestroy {
  readonly pageSize = LI_DEFAULT_PAGE_SIZE
  readonly filters: { value: string, label: string }[]

  filter: string
  page = 0
  totalCount = 0
  items: LiveInteractionFormSummary[] = []
  loading = false
  loadError = ''
  expandedGroupId: string | null = null
  /** kept across pages and filters */
  selected = new Map<string, LiveInteractionFormSummary>()

  private searchSub: Subscription | null = null
  private attached: Set<string>

  constructor(
    private dialogRef: MatDialogRef<LiFormsPickerDialogComponent, LiPickerDialogResult>,
    @Inject(MAT_DIALOG_DATA) public data: LiPickerDialogData,
    private liveInteractionService: LiveInteractionService,
    @Optional() @Inject(LIVE_INTERACTION_CONFIG) config?: LiveInteractionConfig,
  ) {
    const createdByMe = config && config.createdByMeFilter
    this.filters = createdByMe
      ? [{ value: createdByMe, label: 'Created By Me' }, { value: LI_FILTER_MY_ORG, label: 'My Organisation' }]
      : [{ value: LI_FILTER_MY_ORG, label: 'My Organisation' }]
    this.filter = this.filters[0].value
    this.attached = new Set((data && data.attachedGroupIds) || [])
  }

  ngOnInit(): void {
    this.search()
  }

  ngOnDestroy(): void {
    if (this.searchSub) {
      this.searchSub.unsubscribe()
    }
  }

  get filterLabel(): string {
    const option = this.filters.find(item => item.value === this.filter)
    return option ? option.label : ''
  }

  get remainingSlots(): number {
    return Math.max(0, (this.data && this.data.remainingSlots) || 0)
  }

  /** false when the host sets no limit (Infinity) */
  get hasCap(): boolean {
    return isFinite(this.remainingSlots)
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

  onFilter(filter: string): void {
    this.filter = filter
    this.page = 0
    this.search()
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
      .searchGroups({ filter: this.filter, page: this.page, limit: this.pageSize })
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

  isSelected(form: LiveInteractionFormSummary): boolean {
    return this.selected.has(form.groupId)
  }

  canSelect(form: LiveInteractionFormSummary): boolean {
    return !this.isAttached(form) && (this.isSelected(form) || this.selected.size < this.remainingSlots)
  }

  toggle(form: LiveInteractionFormSummary, checked: boolean): void {
    if (checked && this.canSelect(form)) {
      this.selected.set(form.groupId, form)
    } else if (!checked) {
      this.selected.delete(form.groupId)
    }
  }

  toggleExpanded(form: LiveInteractionFormSummary): void {
    this.expandedGroupId = this.expandedGroupId === form.groupId ? null : form.groupId
  }

  createNew(): void {
    this.dialogRef.close({ action: 'createNew' })
  }

  close(): void {
    this.dialogRef.close(undefined)
  }

  done(): void {
    this.dialogRef.close({ action: 'done', forms: Array.from(this.selected.values()) })
  }

  trackByGroup(_index: number, form: LiveInteractionFormSummary): string {
    return form.groupId
  }
}
