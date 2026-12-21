import { DOCUMENT } from '@angular/common'
import { Inject, Injectable, OnDestroy } from '@angular/core'

const HOVER_GAP = 12
const HOVER_MAX_WIDTH = 420
const HOVER_MAX_HEIGHT = 320
const EDGE = 8
const OPEN_MS = 260
const CLOSE_MS = 220
/** above the dialog overlay (cdk-overlay-container is 1000) */
const Z_INDEX = '2000'

/**
 * Bigger views of a question's or option's image (as in the creation portal's question list): a preview beside it on hover, and a full view on click
 * that grows out of the image and shrinks back into it when closed (Close, the backdrop or Escape). Drawn on the
 * document body, so a dialog's overlay neither clips nor offsets it.
 */
@Injectable({
  providedIn: 'root',
})
export class LiPlayImageZoomService implements OnDestroy {
  private hover: HTMLElement | null = null
  private lightbox: HTMLElement | null = null
  private source: HTMLImageElement | null = null
  private returnFocus: HTMLElement | null = null
  private closing = false

  /** Escape closes the full view only, not the dialog under it: caught before the dialog's own listener */
  private readonly onKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' || event.key === 'Esc') {
      event.preventDefault()
      event.stopPropagation()
      this.close()
    }
  }

  constructor(@Inject(DOCUMENT) private document: Document) { }

  ngOnDestroy(): void {
    this.hideHover()
    this.removeLightbox()
  }

  get isOpen(): boolean {
    return !!this.lightbox
  }

  /** A preview beside the image, when the image is shown smaller than it is */
  showHover(image: HTMLImageElement): void {
    this.hideHover()
    if (this.lightbox || !image.src || !shownSmaller(image)) {
      return
    }
    const viewWidth = this.viewWidth
    const viewHeight = this.viewHeight
    const rect = image.getBoundingClientRect()
    const size = fit(image.naturalWidth, image.naturalHeight,
      Math.min(HOVER_MAX_WIDTH, viewWidth * 0.45), Math.min(HOVER_MAX_HEIGHT, viewHeight - 2 * EDGE))
    const roomRight = viewWidth - rect.right - HOVER_GAP - EDGE
    const left = roomRight >= size.width
      ? rect.right + HOVER_GAP
      : Math.max(EDGE, rect.left - HOVER_GAP - size.width)
    const top = clamp(rect.top + rect.height / 2 - size.height / 2, EDGE, viewHeight - size.height - EDGE)

    const preview = this.document.createElement('div')
    preview.className = 'sb-uic-li-image-hover'
    preview.setAttribute('aria-hidden', 'true')
    Object.assign(preview.style, {
      position: 'fixed',
      left: `${left}px`,
      top: `${top}px`,
      width: `${size.width}px`,
      height: `${size.height}px`,
      zIndex: Z_INDEX,
      pointerEvents: 'none',
      background: '#ffffff',
      borderRadius: '6px',
      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
      overflow: 'hidden',
    })
    preview.appendChild(this.copyOf(image, { width: '100%', height: '100%', objectFit: 'contain' }))
    this.document.body.appendChild(preview)
    this.hover = preview
    this.animate(preview, [{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'none' }], 120)
  }

  hideHover(): void {
    if (this.hover) {
      this.hover.remove()
      this.hover = null
    }
  }

  /** The full image over everything, grown out of the image clicked */
  open(image: HTMLImageElement): void {
    this.hideHover()
    if (this.lightbox || !image.src) {
      return
    }
    const active = this.document.activeElement
    this.returnFocus = active instanceof HTMLElement ? active : null
    this.source = image
    this.closing = false

    const overlay = this.document.createElement('div')
    overlay.className = 'sb-uic-li-image-lightbox'
    overlay.setAttribute('role', 'dialog')
    overlay.setAttribute('aria-modal', 'true')
    overlay.setAttribute('aria-label', image.alt || 'Image')
    Object.assign(overlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: Z_INDEX,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(0, 0, 0, 0.82)',
      cursor: 'zoom-out',
    })
    const full = this.copyOf(image, {
      maxWidth: '90vw',
      maxHeight: '86vh',
      objectFit: 'contain',
      borderRadius: '4px',
      background: '#ffffff',
      boxShadow: '0 12px 40px rgba(0, 0, 0, 0.4)',
      transformOrigin: 'top left',
      cursor: 'default',
    })
    const closeButton = this.document.createElement('button')
    closeButton.type = 'button'
    closeButton.textContent = '✕'
    closeButton.setAttribute('aria-label', 'Close image')
    Object.assign(closeButton.style, {
      position: 'absolute',
      top: '16px',
      right: '16px',
      width: '40px',
      height: '40px',
      border: '0',
      borderRadius: '20px',
      background: 'rgba(255, 255, 255, 0.92)',
      color: '#1f1f1f',
      fontSize: '18px',
      lineHeight: '40px',
      cursor: 'pointer',
    })
    overlay.appendChild(full)
    overlay.appendChild(closeButton)
    overlay.addEventListener('click', event => {
      if (event.target !== full) {
        this.close()
      }
    })
    this.document.addEventListener('keydown', this.onKeydown, true)
    this.document.body.appendChild(overlay)
    this.lightbox = overlay
    closeButton.focus()

    this.animate(overlay, [{ background: 'rgba(0, 0, 0, 0)' }, { background: 'rgba(0, 0, 0, 0.82)' }], OPEN_MS)
    const from = this.offsetFrom(image, full)
    if (from) {
      this.animate(full, [{ transform: from }, { transform: 'none' }], OPEN_MS)
    }
  }

  /** Shrinks the full image back into the image it came from, then removes it */
  close(): void {
    const overlay = this.lightbox
    if (!overlay || this.closing) {
      return
    }
    this.closing = true
    this.document.removeEventListener('keydown', this.onKeydown, true)
    const full = overlay.querySelector('img') as HTMLImageElement | null
    const to = full && this.source ? this.offsetFrom(this.source, full) : null
    const button = overlay.querySelector('button')
    if (button) {
      button.style.visibility = 'hidden'
    }
    const animations = [
      this.animate(overlay, [{ background: 'rgba(0, 0, 0, 0.82)' }, { background: 'rgba(0, 0, 0, 0)' }], CLOSE_MS),
      full && to
        ? this.animate(full, [{ transform: 'none' }, { transform: to }], CLOSE_MS)
        : full ? this.animate(full, [{ opacity: 1 }, { opacity: 0 }], CLOSE_MS) : Promise.resolve(),
    ]
    Promise.all(animations).then(() => this.removeLightbox())
  }

  private removeLightbox(): void {
    this.document.removeEventListener('keydown', this.onKeydown, true)
    if (this.lightbox) {
      this.lightbox.remove()
      this.lightbox = null
    }
    this.source = null
    this.closing = false
    if (this.returnFocus && this.document.contains(this.returnFocus)) {
      this.returnFocus.focus()
    }
    this.returnFocus = null
  }

  private copyOf(image: HTMLImageElement, style: Partial<CSSStyleDeclaration>): HTMLImageElement {
    const copy = this.document.createElement('img')
    copy.src = image.currentSrc || image.src
    copy.alt = image.alt || ''
    Object.assign(copy.style, { display: 'block' }, style)
    return copy
  }

  /** The transform that puts the full image over the small one; null when the small one is not on screen */
  private offsetFrom(small: HTMLImageElement, full: HTMLImageElement): string | null {
    if (!this.document.contains(small)) {
      return null
    }
    const a = small.getBoundingClientRect()
    const b = full.getBoundingClientRect()
    if (!a.width || !a.height || !b.width || !b.height) {
      return null
    }
    return `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`
  }

  /** Resolves when done; at once where there is no Web Animations API, or the user asks for less motion */
  private animate(element: HTMLElement, keyframes: Keyframe[], duration: number): Promise<void> {
    const view = this.document.defaultView
    const reduced = !!(view && view.matchMedia && view.matchMedia('(prefers-reduced-motion: reduce)').matches)
    if (reduced || typeof element.animate !== 'function') {
      return Promise.resolve()
    }
    const animation = element.animate(keyframes, { duration, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'both' })
    return new Promise(resolve => {
      animation.onfinish = () => resolve()
      animation.oncancel = () => resolve()
    })
  }

  private get viewWidth(): number {
    const view = this.document.defaultView
    return (view && view.innerWidth) || this.document.documentElement.clientWidth
  }

  private get viewHeight(): number {
    const view = this.document.defaultView
    return (view && view.innerHeight) || this.document.documentElement.clientHeight
  }
}

/** shown at least a little smaller than its own size, so a bigger view shows more */
function shownSmaller(image: HTMLImageElement): boolean {
  return image.naturalWidth > image.clientWidth + 8 || image.naturalHeight > image.clientHeight + 8
}

function fit(width: number, height: number, maxWidth: number, maxHeight: number): { width: number, height: number } {
  if (!width || !height) {
    return { width: maxWidth, height: maxHeight }
  }
  const scale = Math.min(1, maxWidth / width, maxHeight / height)
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max))
}
