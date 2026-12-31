import {
  Component, EventEmitter, Input, OnChanges, OnDestroy, Output, QueryList, SimpleChanges, ViewChildren,
} from '@angular/core'
import { moveItemInArray } from '@angular/cdk/drag-drop'
import { Observable, Subscription } from 'rxjs'
import { map } from 'rxjs/operators'
import {
  LI_MAX_QUESTIONS,
  LI_TITLE_MAX_LENGTH,
  LI_TITLE_MIN_LENGTH,
  LI_TITLE_PATTERN_ERROR,
} from '../constants/live-interaction.constants'
import { LiFormSaved, LiFormValue } from '../models/live-interaction.model'
import { LiveInteractionApiError, LiveInteractionService } from '../services/live-interaction.service'
import { LiQuestionEditorComponent } from '../li-question-editor/li-question-editor.component'
import {
  LiQuestionDraft,
  fromQuestionDraft,
  newQuestionDraft,
  questionIssues,
  toQuestionDraft,
} from './li-form-draft'

// as the server names a copy
const COPY_SUFFIX = ' (Copy)'

/**
 * Builds a Live Interaction form: Resource Title, 1 to 10 question cards, + Add Questions, and Delete / Add.
 * The cards are an accordion with one open at a time, numbered in the order they are saved and shown to learners;
 * dragging a card, or the arrow keys on its handle, changes that order.
 * Add saves the whole form in one call (create); with groupId set it reads Update and replaces the form's
 * questions (update). Spec §3.5.
 *
 * - New form: leave groupId and form unset.
 * - Use as Template: pass the copy as form, without groupId. Add makes a new form.
 * - Edit: pass groupId and the form to edit (with its updatedOn and locked, as read gives them; the
 *   li-resource reads it). With groupId and no form the builder stays disabled rather than overwrite the
 *   form with an empty one.
 *
 * After a save it emits saved and resets to an empty new form. Delete discards the draft and emits cancelled.
 */
@Component({
  selector: 'sb-uic-li-form-builder',
  templateUrl: './li-form-builder.component.html',
  styleUrls: ['./li-form-builder.component.scss'],
  standalone: false,
})
export class LiFormBuilderComponent implements OnChanges, OnDestroy {
  /** required: the Blended Program the session belongs to */
  @Input() programId = ''
  /** required for a new form: the Offline Session it is made in */
  @Input() sessionId = ''
  /** null from the creator flow; the batch id from the Program Coordinator flow */
  @Input() batchId: string | null = null
  /** set to edit that form */
  @Input() groupId: string | null = null
  /**
   * edit only: the session that owns the form, when it differs from sessionId (a form attached as it is from another
   * session); the update is sent with it. A new form (Add, Use as Template) is always made in sessionId.
   */
  @Input() groupSessionId: string | null = null
  /** prefills the builder: the form to edit, or a copy to save as new */
  @Input() form: LiFormValue | null = null
  /** read-only, for example while the course is in review */
  @Input() disabled = false
  /** the button that drops the draft: 'Delete' (default) or 'Clear' (Program Coordinator) */
  @Input() discardLabel = 'Delete'
  /** the save button's label; by default 'Add' for a new form, 'Update' when editing */
  @Input() submitLabel: string | null = null
  /** Resource Title limits; the Program Coordinator's are 10 to 100 */
  @Input() titleMinLength = LI_TITLE_MIN_LENGTH
  @Input() titleMaxLength = LI_TITLE_MAX_LENGTH
  /** optional rule the trimmed Resource Title must match (the Program Coordinator's: no HTML or JS); none by default */
  @Input() titlePattern: RegExp | string | null = null
  /** shown when the title does not match titlePattern */
  @Input() titlePatternError: string | null = null

  @Output() saved = new EventEmitter<LiFormSaved>()
  @Output() cancelled = new EventEmitter<void>()
  /** every failed save, for the host to log; the builder already shows it */
  @Output() error = new EventEmitter<LiveInteractionApiError>()

  readonly maxQuestions = LI_MAX_QUESTIONS

  title = ''
  /** shows the title's error once the field has been left */
  titleTouched = false
  questions: LiQuestionDraft[] = [newQuestionDraft()]
  /** key of the open question card; null when all are collapsed */
  openKey: number | null = this.questions[0].key
  /** the form being edited; null for a new form */
  editingGroupId: string | null = null
  saving = false
  /** the update was refused because the form has what locks it; only Use as Template is left */
  locked = false
  saveError = ''
  loadError = ''

  @ViewChildren(LiQuestionEditorComponent) private editors!: QueryList<LiQuestionEditorComponent>

  private description = ''
  private updatedOn: string | undefined
  private saveSub: Subscription | null = null

  constructor(private liveInteractionService: LiveInteractionService) { }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['form'] || changes['groupId']) {
      this.load(this.groupId, this.form)
    }
  }

  ngOnDestroy(): void {
    this.cancelSave()
  }

  get isEdit(): boolean {
    return !!this.editingGroupId
  }

  get formDisabled(): boolean {
    return this.disabled || this.saving || !!this.loadError
  }

  get titleValid(): boolean {
    const title = this.title.trim()
    return title.length > 0 && title.length >= this.titleMinLength && title.length <= this.titleMaxLength
      && this.titleMatchesPattern
  }

  private get titleMatchesPattern(): boolean {
    return !this.titlePattern || new RegExp(this.titlePattern).test(this.title.trim())
  }

  get titleError(): string {
    const title = this.title.trim()
    if (title.length > 0 && title.length < this.titleMinLength) {
      return `Use at least ${this.titleMinLength} characters`
    }
    if (title.length > this.titleMaxLength) {
      return `Use at most ${this.titleMaxLength} characters`
    }
    if (title.length > 0 && !this.titleMatchesPattern) {
      return this.titlePatternError || LI_TITLE_PATTERN_ERROR
    }
    return 'Enter a resource title'
  }

  get canAddQuestion(): boolean {
    return !this.formDisabled && this.questions.length < LI_MAX_QUESTIONS
  }

  get canReorder(): boolean {
    return !this.formDisabled && this.questions.length > 1
  }

  get canSubmit(): boolean {
    return !this.formDisabled
      && !this.locked
      && !!this.programId
      && (this.isEdit || !!this.sessionId)
      && this.titleValid
      && this.questions.length >= 1
      && this.questions.length <= LI_MAX_QUESTIONS
      && this.questions.every(question => questionIssues(question).length === 0)
  }

  addQuestion(): void {
    if (this.canAddQuestion) {
      const question = newQuestionDraft()
      this.questions.push(question)
      this.open(question)
    }
  }

  /** Opens the card and collapses the others, or collapses it when open; works in a read-only form too */
  toggleQuestion(question: LiQuestionDraft): void {
    if (this.openKey === question.key) {
      this.openKey = null
    } else {
      this.open(question)
    }
  }

  moveQuestion(from: number, to: number): void {
    if (this.canReorder && from !== to && to >= 0 && to < this.questions.length) {
      moveItemInArray(this.questions, from, to)
      // it names questions by number
      this.saveError = ''
    }
  }

  removeQuestion(index: number): void {
    if (!this.formDisabled && this.questions.length > 1) {
      const [removed] = this.questions.splice(index, 1)
      if (removed.key === this.openKey) {
        this.openKey = this.questions[Math.min(index, this.questions.length - 1)].key
      }
      this.saveError = ''
    }
  }

  onQuestionChanged(): void {
    this.saveError = ''
  }

  submit(): void {
    if (!this.canSubmit) {
      return
    }
    this.saving = true
    this.saveError = ''
    this.saveSub = this.save().subscribe({
      next: result => {
        this.saving = false
        this.saveSub = null
        this.load(null, null)
        this.saved.emit(result)
      },
      error: (err: LiveInteractionApiError) => {
        this.saving = false
        this.saveSub = null
        if (err && err.isGroupLocked) {
          this.locked = true
        } else {
          this.saveError = liSaveErrorMessage(err)
        }
        this.error.emit(err)
      },
    })
  }

  /** Turns the locked form into a new one with the same questions, so Add saves a changed copy */
  useAsTemplate(): void {
    this.editingGroupId = null
    this.updatedOn = undefined
    this.locked = false
    this.saveError = ''
    this.title = withCopySuffix(this.title)
  }

  /** Delete: drops the draft and tells the host */
  discard(): void {
    this.cancelSave()
    this.load(null, null)
    this.cancelled.emit()
  }

  trackByKey(_index: number, question: LiQuestionDraft): number {
    return question.key
  }

  private save(): Observable<LiFormSaved> {
    const title = this.title.trim()
    const questions = this.questions.map(fromQuestionDraft)
    const programId = this.programId
    const sessionId = this.sessionId
    const batchId = this.batchId
    if (this.editingGroupId) {
      const groupId = this.editingGroupId
      const groupSessionId = this.groupSessionId || sessionId
      return this.liveInteractionService
        .updateGroup(programId, groupId, {
          sessionId: groupSessionId, title, description: this.description, updatedOn: this.updatedOn, questions,
        })
        .pipe(map(result => ({
          action: 'updated' as const,
          groupId: result.groupId || groupId,
          programId,
          sessionId,
          batchId,
          title,
          questionCount: result.questionCount,
          updatedOn: result.updatedOn,
        })))
    }
    return this.liveInteractionService
      .createGroup({ programId, sessionId, batchId, title, description: this.description, questions })
      .pipe(map(result => ({
        action: 'created' as const,
        groupId: result.groupId,
        programId: result.programId || programId,
        sessionId: result.sessionId || sessionId,
        batchId: result.batchId === undefined ? batchId : result.batchId,
        title,
        questionCount: result.questionCount,
        updatedOn: result.updatedOn,
      })))
  }

  private load(groupId: string | null, form: LiFormValue | null): void {
    this.cancelSave()
    this.locked = false
    this.saveError = ''
    this.loadError = groupId && !form ? 'This interaction couldn\'t be loaded for editing.' : ''
    this.editingGroupId = groupId || null
    this.title = (form && form.title) || ''
    // a saved title that breaks the rules says so at once, as Update stays disabled
    this.titleTouched = !!this.title && !this.titleValid
    this.description = (form && form.description) || ''
    this.updatedOn = groupId && form ? form.updatedOn : undefined
    // known from read, so the user is told before changing anything, not after Update is refused
    this.locked = !!(groupId && form && form.locked)
    this.questions = form && form.questions && form.questions.length
      ? form.questions.map(toQuestionDraft)
      : [newQuestionDraft()]
    this.openKey = this.questions[0].key
  }

  private open(question: LiQuestionDraft): void {
    this.openKey = question.key
    // once rendered: collapsing the card above can leave this one out of view
    setTimeout(() => this.editors?.find(editor => editor.question === question)?.reveal())
  }

  private cancelSave(): void {
    if (this.saveSub) {
      this.saveSub.unsubscribe()
      this.saveSub = null
    }
    this.saving = false
  }
}

const SAVE_FAILED = 'Couldn\'t save the interaction. Please try again.'

/**
 * What a refused save tells the user. A request the server found invalid (RTS_INVALID_REQUEST) names the field, e.g.
 * "questions[0].options[1].text: duplicate option text", which reads as "Question 1, option 2: duplicate option text.";
 * any other failure gets the general message.
 */
export function liSaveErrorMessage(err: LiveInteractionApiError | null | undefined): string {
  const message = err ? err.serverMessage : ''
  if (!err || !message || err.code !== 'RTS_INVALID_REQUEST') {
    return SAVE_FAILED
  }
  const field = /^questions\[(\d+)\](?:\.options\[(\d+)\])?(?:\.[\w.]+)?\s*:\s*(.+)$/.exec(message)
  if (!field) {
    return `Couldn't save the interaction: ${withFullStop(message)}`
  }
  const where = `Question ${Number(field[1]) + 1}` + (field[2] !== undefined ? `, option ${Number(field[2]) + 1}` : '')
  return `Couldn't save the interaction. ${where}: ${withFullStop(field[3])}`
}

function withFullStop(text: string): string {
  const trimmed = text.trim()
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`
}

/** The title with " (Copy)" on the end, shortened so it stays within the title limit */
export function withCopySuffix(title: string): string {
  const base = title.trim()
  if (base.toLowerCase().endsWith(COPY_SUFFIX.trim().toLowerCase())) {
    return base.slice(0, LI_TITLE_MAX_LENGTH)
  }
  return base.slice(0, LI_TITLE_MAX_LENGTH - COPY_SUFFIX.length).replace(/\s+$/, '') + COPY_SUFFIX
}
