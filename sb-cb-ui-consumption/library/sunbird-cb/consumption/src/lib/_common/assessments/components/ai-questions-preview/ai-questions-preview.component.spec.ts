import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing'
import { MatDialog, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { of } from 'rxjs'

import { AiQuestionsPreviewComponent, IAiQuestionsPreviewData } from './ai-questions-preview.component'
import { ConfirmationDialogComponent } from '../../../dialog-components/confirmation-dialog/confirmation-dialog.component'
import { buildAiQuestionNodes } from '../../service/ai-question-nodes'

const response = {
  assessment_data: {
    questions: {
      'Multiple Choice Question': [{
        question_id: 'MCQ_001', question_type: 'MCQ', question_text: 'What shape is the moon?',
        options: [{ text: 'Square', index: 0 }, { text: 'Round', index: 1 }], correct_option_index: 1,
      }],
      'FTB Question': [{
        question_id: 'FTB_001', question_type: 'FTB', question_text: 'The ____ rises in the ____.',
        options: [{ text: 'east', index: 0 }, { text: 'sun', index: 1 }], correct_option_index: [1, 0],
      }],
      'MTF Question': [{
        question_id: 'MTF_001', question_type: 'MTF', matching_context: 'Match the planet with its colour.',
        pairs: [{ left: 'Mars', right: 'Red' }, { left: 'Neptune', right: 'Blue' }],
      }],
    },
    question_order: ['MCQ_001', 'FTB_001', 'MTF_001'],
  },
}

function generatedQuestions(): any[] {
  let count = 0
  const { nodes } = buildAiQuestionNodes(response, { compatibilityLevel: 6 }, () => `q${++count}`)
  return Object.values(nodes).map(node => node.metadata)
}

describe('AiQuestionsPreviewComponent', () => {
  let fixture: ComponentFixture<AiQuestionsPreviewComponent>
  let component: AiQuestionsPreviewComponent
  let dialogRef: { close: jest.Mock }
  let dialog: { open: jest.Mock }
  let downloads: Array<{ name: string, blob: Blob }>

  function render(data: Partial<IAiQuestionsPreviewData> = {}): HTMLElement {
    TestBed.configureTestingModule({
      declarations: [AiQuestionsPreviewComponent],
      // The real button, so its content goes where Material puts it
      imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule],
      providers: [
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MatDialog, useValue: dialog },
        {
          provide: MAT_DIALOG_DATA,
          useValue: { questions: generatedQuestions(), duplicates: [], skipped: [], overLimitCount: 0, ...data },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    fixture = TestBed.createComponent(AiQuestionsPreviewComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
    return fixture.nativeElement
  }

  const text = (element: Element | null) => (element?.textContent || '').replace(/\s+/g, ' ').trim()
  /** A row's parts, which the page spaces apart with CSS, joined by a space. */
  const parts = (element: Element) => Array.from(element.children).map(text).filter(Boolean).join(' ')
  const read = (blob: Blob, as: 'text' | 'bytes') => new Promise<any>(resolve => {
    const reader = new FileReader()
    reader.onload = () => resolve(as === 'text' ? reader.result : new Uint8Array(reader.result as ArrayBuffer))
    as === 'text' ? reader.readAsText(blob) : reader.readAsArrayBuffer(blob)
  })
  const buttons = (element: HTMLElement) => Array.from(element.querySelectorAll('.modal-foot button')) as HTMLButtonElement[]
  /** Answers the "are you sure" dialog with the given choice. */
  const answerConfirmation = (discard: boolean) => dialog.open.mockReturnValue({ afterClosed: () => of(discard) })

  beforeEach(() => {
    dialogRef = { close: jest.fn() }
    dialog = { open: jest.fn() }
    downloads = []
    let lastBlob: Blob
    // jsdom has no object URLs
    Object.assign(URL, {
      createObjectURL: jest.fn((blob: Blob) => {
        lastBlob = blob
        return 'blob:questions'
      }),
      revokeObjectURL: jest.fn(),
    })
    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function(this: HTMLAnchorElement) {
      downloads.push({ name: this.download, blob: lastBlob })
    })
  })

  afterEach(() => jest.restoreAllMocks())

  it('should list each generated question with its options and answers', () => {
    const element = render()

    expect(Array.from(element.querySelectorAll('.question-title')).map(parts)).toEqual([
      'Q1 What shape is the moon? Single Selection MCQ',
      'Q2 The ____ rises in the ____ . Fill in the Blanks',
      'Q3 Match the planet with its colour. Match the Following',
    ])
    const options = (index: number) => Array.from(element.querySelectorAll('.question-panel')[index].querySelectorAll('.option-item'))
    expect(options(0).map(option => option.classList.contains('correct-option'))).toEqual([false, true])
    // A basic assessment fills the blanks in order: sun is the first blank, east the second
    expect(options(1).map(parts)).toEqual(['1 sun Blank 1', '2 east Blank 2'])
    expect(options(2).map(parts)).toEqual(['1 Mars Red', '2 Neptune Blue'])
  })

  it('should add the questions and download them as a CSV in the bulk upload format', async () => {
    render()

    component.addAndDownload()

    expect(downloads.length).toBe(1)
    expect(downloads[0].name).toMatch(/^ai_generated_questions_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}\.csv$/)
    // Starts with the UTF-8 byte order mark, which reading it as text then drops
    expect(Array.from((await read(downloads[0].blob, 'bytes')).slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])
    const csv: string = await read(downloads[0].blob, 'text')
    expect(csv.split('\r\n')[0]).toMatch(/^QuestionNo,QuestionType,Question,Option1,isOption1Correct,/)
    expect(csv.split('\r\n').length).toBe(4)
    expect(dialogRef.close).toHaveBeenCalledWith({ action: 'ADD' })
  })

  describe('Download CSV', () => {
    it('should show progress until the browser\'s save window takes focus, then close without adding', fakeAsync(() => {
      const element = render()

      component.downloadOnly()
      fixture.detectChanges()

      expect(downloads.length).toBe(1)
      expect(dialogRef.close).not.toHaveBeenCalled()
      const [cancel, download, add] = buttons(element)
      expect(text(download)).toBe('Preparing CSV…')
      expect([cancel.disabled, download.disabled, add.disabled]).toEqual([true, true, true])
      expect(text(element.querySelector('.foot-msg'))).toBe('Preparing the CSV. Your browser may ask where to save it.')

      window.dispatchEvent(new Event('blur'))

      expect(dialogRef.close).toHaveBeenCalledWith({ action: 'DOWNLOAD' })
      tick(3000)
      expect(dialogRef.close).toHaveBeenCalledTimes(1)
      flush()
    }))

    it('should keep its icon, and the spinner that stands in for it, in the button\'s icon slot', fakeAsync(() => {
      const element = render()
      const download = () => buttons(element)[1]
      const inIconSlot = (tag: string) => Array.from(download().children).some(child => child.tagName === tag)
      const inLabel = (tag: string) => !!download().querySelector(`.mdc-button__label ${tag}`)

      expect([inIconSlot('MAT-ICON'), inLabel('mat-icon')]).toEqual([true, false])

      component.downloadOnly()
      fixture.detectChanges()

      expect([inIconSlot('MAT-SPINNER'), inLabel('mat-spinner'), inIconSlot('MAT-ICON')]).toEqual([true, false, false])
      flush()
    }))

    it('should close after a moment when the browser saves without asking', fakeAsync(() => {
      render()

      component.downloadOnly()
      tick(2999)
      expect(dialogRef.close).not.toHaveBeenCalled()
      tick(1)

      expect(dialogRef.close).toHaveBeenCalledWith({ action: 'DOWNLOAD' })
      window.dispatchEvent(new Event('blur'))
      expect(dialogRef.close).toHaveBeenCalledTimes(1)
      flush()
    }))

    it('should download once however often it is clicked while waiting', fakeAsync(() => {
      render()

      component.downloadOnly()
      component.downloadOnly()
      tick(3000)

      expect(downloads.length).toBe(1)
      expect(dialogRef.close).toHaveBeenCalledTimes(1)
      flush()
    }))

    it('should keep the file readable until a browser that asks where to save has taken it', fakeAsync(() => {
      render()

      component.downloadOnly()
      tick(39999)
      expect(URL.revokeObjectURL).not.toHaveBeenCalled()
      tick(1)

      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:questions')
    }))
  })

  it('should write the level column for a question weightage assessment', async () => {
    render({ isQuestionWeightage: true })

    component.downloadOnly()

    const csv: string = await read(downloads[0].blob, 'text')
    expect(csv.split('\r\n')[0]).toMatch(/^QuestionNo,QuestionType,Question,QuestionTagging,/)
  })

  it('should warn that the questions will be lost, and close only once that is confirmed', () => {
    render()
    answerConfirmation(false)

    component.cancel()

    expect(dialog.open).toHaveBeenCalledWith(ConfirmationDialogComponent, expect.objectContaining({
      data: expect.objectContaining({ planeDescription: expect.stringContaining('All the generated questions will be lost') }),
    }))
    expect(dialogRef.close).not.toHaveBeenCalled()

    answerConfirmation(true)
    component.cancel()

    expect(dialogRef.close).toHaveBeenCalledWith()
    expect(downloads.length).toBe(0)
  })

  it('should ask before closing from the header too', () => {
    const element = render()
    answerConfirmation(false)

    const headerClose = element.querySelector('.modal-head button') as HTMLButtonElement
    headerClose.click()

    expect(dialog.open).toHaveBeenCalled()
    expect(dialogRef.close).not.toHaveBeenCalled()
  })

  it('should list the questions the assessment already has', () => {
    const element = render({ duplicates: [{ text: 'What is the moon?', qType: 'MCQ-SCA' }] })

    expect(text(element.querySelector('.notice'))).toBe('info 1 generated question is already in this assessment, so it is not included.')
    const rows = Array.from(element.querySelectorAll('.duplicates .duplicate-row'))
    expect(rows.map(parts)).toEqual(['What is the moon? Single Selection MCQ'])
  })

  it('should list each question that could not be used with why, and say how many the section had no room for', () => {
    const element = render({
      skipped: [{ text: 'Pick two', reason: 'It needs at least two correct options.' }, { text: '', reason: 'It has no question or option text.' }],
      overLimitCount: 1,
    })

    const notice = text(element.querySelector('.notice'))
    expect(notice).toContain('2 generated questions are incomplete or invalid, so they cannot be added.')
    expect(notice).toContain('1 generated question was left out, as the section has no room for it.')
    expect(Array.from(element.querySelectorAll('.skipped .duplicate-row')).map(text)).toEqual([
      'Pick two It needs at least two correct options.',
      'Question with no text It has no question or option text.',
    ])
  })

  it('should only let the list be closed, without asking, when none of the questions can be added', () => {
    const element = render({ questions: [], duplicates: [{ text: 'What is the moon?', qType: 'MCQ-SCA' }] })

    const [close, download, add] = buttons(element)
    expect(text(close)).toBe('Close')
    expect([download.disabled, add.disabled]).toEqual([true, true])

    close.click()

    expect(dialog.open).not.toHaveBeenCalled()
    expect(dialogRef.close).toHaveBeenCalledWith()
  })
})
