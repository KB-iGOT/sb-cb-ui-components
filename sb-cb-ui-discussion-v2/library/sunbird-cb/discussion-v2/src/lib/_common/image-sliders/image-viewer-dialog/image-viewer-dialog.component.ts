import { Component, HostListener, Inject, ViewEncapsulation } from '@angular/core'
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog'

export interface IImageViewerData {
  images: string[]
  index?: number
}

@Component({
  selector: 'd-v2-image-viewer-dialog',
  templateUrl: './image-viewer-dialog.component.html',
  styleUrls: ['./image-viewer-dialog.component.scss'],
  encapsulation: ViewEncapsulation.None,
  standalone: false,
})
export class ImageViewerDialogComponent {
  images: string[] = []
  currentIndex = 0

  constructor(
    private dialogRef: MatDialogRef<ImageViewerDialogComponent>,
    @Inject(MAT_DIALOG_DATA) data: IImageViewerData,
  ) {
    this.images = (data && data.images) || []
    const index = (data && data.index) || 0
    this.currentIndex = index >= 0 && index < this.images.length ? index : 0
  }

  get hasMultiple(): boolean {
    return this.images.length > 1
  }

  prev() {
    if (this.hasMultiple) {
      this.currentIndex = (this.currentIndex - 1 + this.images.length) % this.images.length
    }
  }

  next() {
    if (this.hasMultiple) {
      this.currentIndex = (this.currentIndex + 1) % this.images.length
    }
  }

  close() {
    this.dialogRef.close()
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft') {
      this.prev()
    } else if (event.key === 'ArrowRight') {
      this.next()
    }
  }
}
