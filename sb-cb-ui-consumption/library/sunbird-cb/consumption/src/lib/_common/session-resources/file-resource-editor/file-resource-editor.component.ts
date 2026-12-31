import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core'
import {
  SESSION_RESOURCE_TITLE_MAX_LENGTH,
  SESSION_RESOURCE_TITLE_MIN_LENGTH,
  formatFileSize,
  resourceTitleError,
} from '../config/session-resource-types'
import { SessionResource, SessionResourceTypeConfig } from '../models/session-resource.model'
import { SessionResourceDataSource } from '../tokens/session-resource.tokens'

/**
 * Resource Title + drag-and-drop file for a file-type resource (HTML now; PDF, MP3, MP4 by config), with
 * Delete / Add (Update when editing). Add has the host create the content and upload the file (spec §3.3).
 */
@Component({
  selector: 'sb-uic-file-resource-editor',
  templateUrl: './file-resource-editor.component.html',
  styleUrls: ['./file-resource-editor.component.scss'],
  standalone: false,
})
export class FileResourceEditorComponent implements OnChanges {
  @Input() sessionId = ''
  @Input() type!: SessionResourceTypeConfig
  /** the resource to edit; null to add a new one */
  @Input() resource: SessionResource | null = null
  @Input() dataSource: SessionResourceDataSource | null = null
  /** the portal's rule for resource names, if any */
  @Input() titlePattern: RegExp | string | null = null
  /** shown when the title does not match titlePattern; the default lists the characters allowed */
  @Input() titlePatternError: string | null = null
  @Input() titleMinLength = SESSION_RESOURCE_TITLE_MIN_LENGTH
  @Input() titleMaxLength = SESSION_RESOURCE_TITLE_MAX_LENGTH
  /** the button that drops the draft: 'Delete' (creator, default) or 'Clear' (Program Coordinator) */
  @Input() discardLabel = 'Delete'
  @Input() disabled = false
  @Output() saved = new EventEmitter<SessionResource>()
  @Output() cancelled = new EventEmitter<void>()

  title = ''
  titleTouched = false
  file: File | null = null
  /** editing, and the saved file has not been removed */
  keepSavedFile = false
  fileError = ''
  saveError = ''
  saving = false

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['resource'] || changes['type']) {
      this.reset()
    }
  }

  get isEdit(): boolean {
    return !!this.resource
  }

  get typeLabel(): string {
    return this.type ? this.type.label : ''
  }

  get savedFileName(): string {
    const url = (this.resource && this.resource.artifactUrl) || ''
    return decodeURIComponent(url.split('?')[0].split('/').pop() || '') || (this.resource ? this.resource.name : '')
  }

  get fileSize(): string {
    return this.file ? formatFileSize(this.file.size) : ''
  }

  get titleError(): string {
    return resourceTitleError(this.title, {
      minLength: this.titleMinLength,
      maxLength: this.titleMaxLength,
      pattern: this.titlePattern,
      patternError: this.titlePatternError,
    })
  }

  get canSubmit(): boolean {
    if (this.disabled || this.saving || !this.dataSource || this.titleError) {
      return false
    }
    if (!this.isEdit) {
      return !!this.file
    }
    const titleChanged = this.title.trim() !== (this.resource as SessionResource).name
    return !!this.file || (this.keepSavedFile && titleChanged)
  }

  onFile(file: File): void {
    this.file = file
    this.keepSavedFile = false
    this.fileError = ''
    this.saveError = ''
  }

  onFileRejected(reason: string): void {
    this.fileError = reason
  }

  removeFile(): void {
    this.file = null
    this.keepSavedFile = false
  }

  async submit(): Promise<void> {
    if (!this.canSubmit || !this.dataSource) {
      return
    }
    this.saving = true
    this.saveError = ''
    try {
      const resource = await this.dataSource.saveFileResource(
        { sessionId: this.sessionId, type: this.type, title: this.title.trim(), file: this.file },
        this.resource,
      )
      this.saving = false
      this.saved.emit(resource)
      this.reset()
    } catch (_error) {
      this.saving = false
      this.saveError = this.isEdit ? 'Couldn\'t update the resource. Please try again.'
        : 'Couldn\'t upload the file. Please try again.'
    }
  }

  /** Delete (or Clear): drops the draft */
  discard(): void {
    this.reset()
    this.cancelled.emit()
  }

  private reset(): void {
    this.title = this.resource ? this.resource.name : ''
    // a saved title that breaks the rules says so at once, as Update stays disabled
    this.titleTouched = !!this.title && !!this.titleError
    this.file = null
    this.keepSavedFile = !!this.resource
    this.fileError = ''
    this.saveError = ''
    this.saving = false
  }
}
