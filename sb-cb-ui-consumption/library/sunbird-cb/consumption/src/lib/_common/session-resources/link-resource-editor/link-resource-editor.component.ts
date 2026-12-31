import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core'
import {
  SESSION_RESOURCE_LINK_PATTERN,
  SESSION_RESOURCE_TITLE_MAX_LENGTH,
  SESSION_RESOURCE_TITLE_MIN_LENGTH,
  resourceTitleError,
} from '../config/session-resource-types'
import { LinkResourceInput, SessionResource } from '../models/session-resource.model'

/**
 * Resource Title + Link for a url resource (PC spec §5.3), with Delete (or Clear) / Add (Update when editing).
 * Nothing is uploaded: the container makes the resource from what this emits.
 */
@Component({
  selector: 'sb-uic-link-resource-editor',
  templateUrl: './link-resource-editor.component.html',
  styleUrls: ['./link-resource-editor.component.scss'],
  standalone: false,
})
export class LinkResourceEditorComponent implements OnChanges {
  /** the resource to edit; null to add a new one */
  @Input() resource: SessionResource | null = null
  @Input() titlePattern: RegExp | string | null = null
  @Input() titlePatternError: string | null = null
  @Input() titleMinLength = SESSION_RESOURCE_TITLE_MIN_LENGTH
  @Input() titleMaxLength = SESSION_RESOURCE_TITLE_MAX_LENGTH
  @Input() discardLabel = 'Delete'
  @Input() disabled = false
  @Output() saved = new EventEmitter<LinkResourceInput>()
  @Output() cancelled = new EventEmitter<void>()

  title = ''
  url = ''
  titleTouched = false
  urlTouched = false

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['resource']) {
      this.reset()
    }
  }

  get isEdit(): boolean {
    return !!this.resource
  }

  get titleError(): string {
    return resourceTitleError(this.title, {
      minLength: this.titleMinLength,
      maxLength: this.titleMaxLength,
      pattern: this.titlePattern,
      patternError: this.titlePatternError,
    })
  }

  get urlError(): string {
    const url = this.url.trim()
    if (!url) {
      return 'Link is mandatory'
    }
    if (!SESSION_RESOURCE_LINK_PATTERN.test(url)) {
      return 'Please enter a valid URL (e.g., https://example.com)'
    }
    return ''
  }

  get canSubmit(): boolean {
    if (this.disabled || this.titleError || this.urlError) {
      return false
    }
    if (!this.resource) {
      return true
    }
    return this.title.trim() !== this.resource.name || this.url.trim() !== (this.resource.artifactUrl || '')
  }

  submit(): void {
    if (!this.canSubmit) {
      return
    }
    this.saved.emit({ title: this.title.trim(), url: this.url.trim() })
    this.reset()
  }

  /** Delete (or Clear): drops the draft */
  discard(): void {
    this.reset()
    this.cancelled.emit()
  }

  private reset(): void {
    this.title = this.resource ? this.resource.name : ''
    this.url = this.resource ? this.resource.artifactUrl || '' : ''
    // a saved title that breaks the rules says so at once, as Update stays disabled
    this.titleTouched = !!this.title && !!this.titleError
    this.urlTouched = false
  }
}
