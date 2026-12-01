import { Directive, ElementRef, Input, NgZone, OnChanges, OnDestroy } from '@angular/core'

/** true when the browser can animate and the person has not asked for less motion */
export function liMotionAllowed(): boolean {
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function'
    || typeof window.matchMedia !== 'function') {
    return false
  }
  try {
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

/**
 * Shows a whole number that counts up (or down) to each new value (screens spec §3.5: the bars' % and count,
 * 400 ms). The first value shows at once; under prefers-reduced-motion every value does. The text is set as text.
 */
@Directive({
  selector: '[liCountUp]',
  standalone: false,
})
export class LiCountUpDirective implements OnChanges, OnDestroy {
  @Input() liCountUp: number | null | undefined = 0
  /** how long a change takes */
  @Input() liCountUpMs = 400

  private shown: number | null = null
  private frame: number | null = null

  constructor(private readonly element: ElementRef<HTMLElement>, private readonly zone: NgZone) { }

  ngOnChanges(): void {
    const target = Math.round(Number(this.liCountUp) || 0)
    this.cancel()
    if (this.shown === null || this.shown === target || !liMotionAllowed() || this.liCountUpMs <= 0) {
      this.render(target)
      return
    }
    const from = this.shown
    const duration = this.liCountUpMs
    let start: number | null = null
    const step = (time: number) => {
      if (start === null) {
        start = time
      }
      const progress = Math.min(1, (time - start) / duration)
      // ease-out, like the bars
      const eased = 1 - Math.pow(1 - progress, 3)
      this.render(Math.round(from + (target - from) * eased))
      this.frame = progress < 1 ? window.requestAnimationFrame(step) : null
    }
    this.zone.runOutsideAngular(() => {
      this.frame = window.requestAnimationFrame(step)
    })
  }

  ngOnDestroy(): void {
    this.cancel()
  }

  private render(value: number): void {
    this.shown = value
    this.element.nativeElement.textContent = String(value)
  }

  private cancel(): void {
    if (this.frame !== null) {
      window.cancelAnimationFrame(this.frame)
      this.frame = null
    }
  }
}
