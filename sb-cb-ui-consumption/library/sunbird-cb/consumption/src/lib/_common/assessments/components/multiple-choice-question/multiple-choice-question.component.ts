import { Component, Input, Output, EventEmitter, OnInit, OnChanges, OnDestroy, SimpleChanges } from '@angular/core'
import { ProgressiveEditorMount } from '../../service/progressive-editor-mount'

@Component({
    selector: 'sb-uic-multiple-choice-question',
    templateUrl: './multiple-choice-question.component.html',
    styleUrls: ['./multiple-choice-question.component.scss'],
    standalone: false
})
export class MultipleChoiceQuestionComponent implements OnInit, OnChanges, OnDestroy {
  @Input() questionType: string = 'MCQ-SCA'; // MCQ-SCA, MCQ-MCA, MCQ-SCA-TF
  @Input() options: any[] = [];
  @Input() isReadOnly: boolean = false;
  @Output() optionsUpdated = new EventEmitter<any[]>();
  @Output() addOptionRequest = new EventEmitter<void>();

  optionsList: any[] = [];
  // Options whose rich text editor has been built. Every option gets one as soon as the
  // question is opened - they are what the author types into - but each is built in its own
  // task rather than all of them together, which is what used to hold the browser long enough
  // that the question looked as though it never opened.
  activeOptionEditors = new Set<any>();
  private readonly editorMount = new ProgressiveEditorMount<any>((option: any) => {
    this.activeOptionEditors.add(option)
  });
  correctAnswer: any = null; // For single select (MCQ-SCA, MCQ-SCA-TF)
  correctAnswers: any = {}; // For multiple select (MCQ-MCA)
  maxOptions: number = 7; // Maximum options for MCQ-SCA and MCQ-MCA

  ngOnInit(): void {
    this.initializeOptions()
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['options'] && !changes['options'].firstChange && this.options && this.options.length > 0
      && this.options !== this.optionsList) {
      this.initializeOptions()
    }
  }

  ngOnDestroy(): void {
    this.editorMount.cancel()
  }

  initializeOptions(): void {
    this.activeOptionEditors.clear()
    // Check if options are provided first (for loading existing data)
    if (this.options && this.options.length > 0) {
      this.optionsList = this.options

      // Set correctAnswer for single choice questions based on isCorrect flag
      if (this.isMCQSCA() || this.isMCQTrueFalse()) {
        const correctOption = this.optionsList.find(opt => opt.isCorrect)
        if (correctOption) {
          this.correctAnswer = correctOption.id
        }
      }

      // For multiple choice, set correctAnswers object
      if (this.isMCQMCA()) {
        this.correctAnswers = {}
        this.optionsList.forEach(opt => {
          if (opt.isCorrect) {
            this.correctAnswers[opt.id] = true
          }
        })
      }

      // Force change detection
      setTimeout(() => {
      }, 0)
    } else if (this.questionType === 'MCQ-SCA-TF') {
      // True/False question - only 2 options (default initialization for new questions)
      this.optionsList = [
        { id: 1, text: '', value: 'True', isCorrect: false },
        { id: 2, text: '', value: 'False', isCorrect: false }
      ]
    } else if (this.options && this.options.length > 0) {
      this.optionsList = this.options

      // Set correctAnswer for single choice questions based on isCorrect flag
      if (this.isMCQSCA() || this.isMCQTrueFalse()) {
        const correctOption = this.optionsList.find(opt => opt.isCorrect)
        if (correctOption) {
          this.correctAnswer = correctOption.id
        }
      }

      // For multiple choice, set correctAnswers object
      if (this.isMCQMCA()) {
        this.correctAnswers = {}
        this.optionsList.forEach(opt => {
          if (opt.isCorrect) {
            this.correctAnswers[opt.id] = true
          }
        })
      }

      // Force change detection
      setTimeout(() => {
      }, 0)
    } else if (this.questionType === 'MCQ-SCA') {
      // Initialize with 2 empty options for MCQ-SCA
      this.optionsList = [
        { id: 1, text: '', isCorrect: false },
        { id: 2, text: '', isCorrect: false }
      ]
    } else if (this.questionType === 'MCQ-MCA') {
      // Initialize with 3 empty options for MCQ-MCA
      this.optionsList = [
        { id: 1, text: '', isCorrect: false },
        { id: 2, text: '', isCorrect: false },
        { id: 3, text: '', isCorrect: false }
      ]
    } else {
      // Default: Initialize with 2 empty options
      this.optionsList = [
        { id: 1, text: '', isCorrect: false },
        { id: 2, text: '', isCorrect: false }
      ]
    }
    this.queueOptionEditors()
  }

  /**
   * Queues an editor for every option, in the order they are listed, so they appear down the
   * list the way the author reads it. A True/False question renders no editors at all, so it
   * queues none.
   */
  private queueOptionEditors(): void {
    if (this.isMCQTrueFalse()) {
      this.editorMount.cancel()
      return
    }
    this.editorMount.restart(this.optionsList)
  }

  isMCQSCA(): boolean {
    return this.questionType === 'MCQ-SCA'
  }

  isMCQMCA(): boolean {
    return this.questionType === 'MCQ-MCA'
  }

  isMCQWeighted(): boolean {
    return this.questionType === 'MCQ-MCA-W'
  }

  isMCQTrueFalse(): boolean {
    return this.questionType === 'MCQ-SCA-TF'
  }

  isOptionEditorActive(option: any): boolean {
    return this.activeOptionEditors.has(option)
  }

  activateOptionEditor(option: any): void {
    if (this.isReadOnly) {
      return
    }
    this.activeOptionEditors.add(option)
  }

  onOptionTextChange(option: any, text: string): void {
    option.text = text
    this.emitOptionsUpdate()
  }

  onCorrectAnswerChange(optionId: number): void {
    // For single select (MCQ-SCA, MCQ-SCA-TF)
    this.optionsList.forEach(opt => {
      opt.isCorrect = opt.id === optionId
    })
    this.correctAnswer = optionId
    this.emitOptionsUpdate()
  }

  onCorrectAnswerToggle(_option: any): void {
    // For multiple select (MCQ-MCA)
    // Note: ngModel already handles the toggle, we just need to emit the update
    this.emitOptionsUpdate()
  }

  onWeightChange(option: any, weight: any): void {
    // For weighted questions (MCQ-MCA-W)
    const weightValue = Number(weight)
    option.weight = isNaN(weightValue) ? 0 : weightValue
    this.emitOptionsUpdate()
  }

  addOption(): void {
    if (this.canAddMoreOptions()) {
      const newId = this.optionsList.length + 1
      const newOption = {
        id: newId,
        text: '',
        isCorrect: false
      }
      this.optionsList.push(newOption)
      this.activateOptionEditor(newOption)
      this.emitOptionsUpdate()
      this.addOptionRequest.emit()
    }
  }

  canAddMoreOptions(): boolean {
    return this.optionsList.length < this.maxOptions
  }

  removeOption(index: number): void {
    if (this.optionsList.length > 2) {
      this.activeOptionEditors.delete(this.optionsList[index])
      this.optionsList.splice(index, 1)
      this.emitOptionsUpdate()
    }
  }

  private emitOptionsUpdate(): void {
    this.optionsUpdated.emit(this.optionsList)
  }
}
