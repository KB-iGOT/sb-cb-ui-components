import {
  Component,
  ComponentRef,
  EventEmitter,
  Inject,
  InjectionToken,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Optional,
  Output,
  SimpleChanges,
  Type,
  ViewChild,
  ViewContainerRef,
} from '@angular/core'
import { hasRichContent } from '../li-form-builder/li-form-draft'

/**
 * What a host's rich text editor offers, so the question and options can use the portal's own editor.
 * The value is HTML; images are the only media the editor should offer (spec §3.5).
 */
export interface LiRichTextEditor {
  /** set once when the editor is made, and again only when the value is changed from outside */
  value: string
  placeholder: string
  /** 'question' or 'option', for the editor's height */
  size: 'question' | 'option'
  /**
   * Emits the HTML on every change: an @Output EventEmitter, or any observable. Typed by shape, so a host
   * built against its own copy of Angular and rxjs (e.g. a linked library) still fits.
   */
  valueChange: LiValueStream
}

export interface LiValueStream {
  subscribe(next: (value: string) => void): { unsubscribe(): void }
}

/**
 * The host's rich text editor component. When it is provided, the question and every option are edited with it;
 * without it they are plain text inputs (options then get their own image upload button).
 */
export const LI_RICH_TEXT_EDITOR = new InjectionToken<Type<LiRichTextEditor>>('LI_RICH_TEXT_EDITOR')

/** Puts the host's LI_RICH_TEXT_EDITOR here and passes its value through */
@Component({
  selector: 'sb-uic-li-rich-text',
  template: `<div class="li-rich" [class.invalid]="invalid"><ng-container #host></ng-container></div>`,
  styles: [`
    :host { display: block; min-width: 0; }
    .li-rich { border: 1px solid transparent; border-radius: 4px; }
    .li-rich.invalid { border-color: #d13924; }
  `],
  standalone: false,
})
export class LiRichTextComponent implements OnInit, OnChanges, OnDestroy {
  @Input() value = ''
  @Input() placeholder = ''
  @Input() size: 'question' | 'option' = 'question'
  @Input() invalid = false
  @Output() valueChange = new EventEmitter<string>()

  @ViewChild('host', { read: ViewContainerRef, static: true }) host!: ViewContainerRef

  private ref: ComponentRef<LiRichTextEditor> | null = null
  private sub: { unsubscribe(): void } | null = null
  /** the last value the editor sent, so it is not pushed back into the editor while typing */
  private fromEditor: string | null = null

  constructor(@Optional() @Inject(LI_RICH_TEXT_EDITOR) private editorType: Type<LiRichTextEditor> | null) { }

  ngOnInit(): void {
    if (!this.editorType) {
      return
    }
    this.ref = this.host.createComponent(this.editorType)
    this.ref.setInput('value', this.value || '')
    this.ref.setInput('placeholder', this.placeholder)
    this.ref.setInput('size', this.size)
    this.sub = this.ref.instance.valueChange.subscribe((html: string) => {
      // an editor reports its content when it loads; that is not an edit, and must not mark the question as worked on
      if (!this.isEdit(html)) {
        return
      }
      this.fromEditor = html
      this.value = html
      this.valueChange.emit(html)
    })
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.ref) {
      return
    }
    if (changes['value'] && this.value !== this.fromEditor) {
      this.ref.setInput('value', this.value || '')
    }
    if (changes['placeholder']) {
      this.ref.setInput('placeholder', this.placeholder)
    }
  }

  /** true when the editor's content differs from the value, counting all empty markup ('', '<p>&nbsp;</p>') as the same */
  private isEdit(html: string): boolean {
    const current = this.value || ''
    if (!hasRichContent(html) && !hasRichContent(current)) {
      return false
    }
    return html !== current
  }

  ngOnDestroy(): void {
    if (this.sub) {
      this.sub.unsubscribe()
    }
    if (this.ref) {
      this.ref.destroy()
    }
  }
}
