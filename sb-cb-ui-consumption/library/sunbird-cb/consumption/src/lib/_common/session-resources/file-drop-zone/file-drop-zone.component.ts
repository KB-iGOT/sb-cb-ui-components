import { Component, EventEmitter, Input, Output } from '@angular/core'
import { formatFileSize } from '../config/session-resource-types'

/**
 * Drag a file here or click to pick one. Checks the extension and size, then emits the file, or the reason
 * it was refused. The library's own copy of the portal's ws-auth-drag-drop-upload.
 */
@Component({
  selector: 'sb-uic-file-drop-zone',
  templateUrl: './file-drop-zone.component.html',
  styleUrls: ['./file-drop-zone.component.scss'],
  standalone: false,
})
export class FileDropZoneComponent {
  /** lower case, with the dot: ['.html'] */
  @Input() extensions: string[] = []
  @Input() maxFileSizeBytes = 0
  /** shown as "Supported file types: …" */
  @Input() typeLabel = ''
  @Input() disabled = false
  @Output() fileSelected = new EventEmitter<File>()
  @Output() fileRejected = new EventEmitter<string>()

  dragging = false

  get accept(): string {
    return this.extensions.join(',')
  }

  get sizeLabel(): string {
    return this.maxFileSizeBytes ? formatFileSize(this.maxFileSizeBytes) : ''
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault()
    if (!this.disabled) {
      this.dragging = true
    }
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault()
    this.dragging = false
  }

  onDrop(event: DragEvent): void {
    event.preventDefault()
    this.dragging = false
    const files = event.dataTransfer && event.dataTransfer.files
    if (!this.disabled && files && files.length) {
      this.take(files[0])
    }
  }

  onPicked(input: HTMLInputElement): void {
    const file = input.files && input.files[0]
    if (file) {
      this.take(file)
    }
    // so picking the same file again still fires change
    input.value = ''
  }

  private take(file: File): void {
    const reason = this.check(file)
    if (reason) {
      this.fileRejected.emit(reason)
    } else {
      this.fileSelected.emit(file)
    }
  }

  /** Why the file cannot be used, or '' when it can */
  check(file: File): string {
    const name = (file.name || '').toLowerCase()
    if (this.extensions.length && !this.extensions.some(extension => name.endsWith(extension))) {
      return `Only ${this.typeLabel || this.extensions.join(', ')} files are supported`
    }
    if (this.maxFileSizeBytes && file.size > this.maxFileSizeBytes) {
      return `The file is larger than ${this.sizeLabel}`
    }
    if (!file.size) {
      return 'The file is empty'
    }
    return ''
  }
}
