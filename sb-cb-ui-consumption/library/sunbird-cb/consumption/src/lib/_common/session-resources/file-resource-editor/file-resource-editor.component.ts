import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core'
import { SESSION_RESOURCE_TITLE_MAX_LENGTH, formatFileSize } from '../config/session-resource-types'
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
  @Input() disabled = false
  @Output() saved = new EventEmitter<SessionResource>()
  @Output() cancelled = new EventEmitter<void>()

  readonly titleMaxLength = SESSION_RESOURCE_TITLE_MAX_LENGTH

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
    const title = this.title.trim()
    if (!title) {
      return 'Resource title is mandatory'
    }
    if (title.length > SESSION_RESOURCE_TITLE_MAX_LENGTH) {
      return `Use at most ${SESSION_RESOURCE_TITLE_MAX_LENGTH} characters`
    }
    if (this.titlePattern && !new RegExp(this.titlePattern).test(title)) {
      return 'Only ( a-z/A-Z , 0-9 . - _ $ / : [ ] \' \' ! ) characters are supported'
    }
    return ''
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

  /** Delete: drops the draft */
  discard(): void {
    this.reset()
    this.cancelled.emit()
  }

  private reset(): void {
    this.title = this.resource ? this.resource.name : ''
    this.titleTouched = false
    this.file = null
    this.keepSavedFile = !!this.resource
    this.fileError = ''
    this.saveError = ''
    this.saving = false
  }
}
