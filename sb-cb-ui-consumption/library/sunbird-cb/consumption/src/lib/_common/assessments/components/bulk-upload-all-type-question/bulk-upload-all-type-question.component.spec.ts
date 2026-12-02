import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog'
import { NO_ERRORS_SCHEMA } from '@angular/core'

import { BulkUploadAllTypeQuestionComponent } from './bulk-upload-all-type-question.component';
import { NsAssessment } from '../../service/assessment.model'

const FTB_TEXT = 'What is <blank> name of first prime minister of India. What is the <blank> of current Prime Minister of India? ' +
  'Indira Gandhi <blank> the first woman Prime Minister of India <blank>.'

/** Rows of the basic new template as XLSX.sheet_to_json returns them (empty cells are omitted) */
function templateRows(): any[] {
  return [
    {
      QuestionNo: '1', QuestionType: 'MCQ-SCA', Question: 'What shape is the moon?',
      Option1: 'Triangle', isOption1Correct: 'No', Option2: 'Square', isOption2Correct: 'No', Option3: 'Round', isOption3Correct: 'Yes',
    },
    {
      QuestionNo: '2', QuestionType: 'MCQ-MCA', Question: 'What are the characteristics of the moon?',
      Option1: 'White', isOption1Correct: 'Yes', Option2: 'Round', isOption2Correct: 'Yes',
      Option3: 'Big', isOption3Correct: 'Yes', Option4: 'Square', isOption4Correct: 'No',
    },
    {
      QuestionNo: '3', QuestionType: 'MTF', Question: 'Match the following to the appropriate choice.',
      Option1: 'Moon', isOption1Correct: 'Sky', Option2: 'Boat', isOption2Correct: 'Water', Option3: 'Car', isOption3Correct: 'Land',
    },
    ftbRow(['the', 'Blank2'], ['name', 'Blank1'], ['was', 'Blank3'], ['and', 'Blank4']),
  ]
}

function ftbRow(...options: [string, string][]): any {
  const row: any = { QuestionNo: '4', QuestionType: 'FTB', Question: FTB_TEXT }
  options.forEach(([text, blank], i) => {
    row[`Option${i + 1}`] = text
    row[`isOption${i + 1}Correct`] = blank
  })
  return row
}

describe('BulkUploadAllTypeQuestionComponent', () => {
  let component: BulkUploadAllTypeQuestionComponent;
  let fixture: ComponentFixture<BulkUploadAllTypeQuestionComponent>;
  let dialogRef: { close: jest.Mock };
  let snackBarOpen: jest.SpyInstance;

  beforeEach(() => {
    dialogRef = { close: jest.fn() }
    TestBed.configureTestingModule({
      declarations: [BulkUploadAllTypeQuestionComponent],
      imports: [HttpClientTestingModule, NoopAnimationsModule],
      providers: [
        { provide: 'environment', useValue: {} },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: { compatibilityLevel: NsAssessment.ECompatibilityLevel.BASIC } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(BulkUploadAllTypeQuestionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    component.assessmentData = { compatibilityLevel: NsAssessment.ECompatibilityLevel.BASIC }
    snackBarOpen = jest.spyOn((component as any).snackBar, 'open').mockReturnValue(undefined as any)
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('basic assessment with the new template', () => {
    it('accepts MCQ-SCA, MCQ-MCA, MTF and FTB questions', () => {
      expect(component.validateTemplate(templateRows())).toBe(true)
      expect(snackBarOpen).not.toHaveBeenCalled()
    })

    it('rejects question types a basic assessment cannot author', () => {
      const rows = templateRows()
      rows[0].QuestionType = 'T/F'
      expect(component.validateTemplate(rows)).toBe(false)
      expect(snackBarOpen.mock.calls[0][0]).toContain('Supported types for basic assessments: MCQ-SCA, MCQ-MCA, FTB, MTF')
    })

    it('rejects columns outside the basic template', () => {
      const rows = templateRows()
      rows[0].QuestionTagging = 'Easy'
      expect(component.validateTemplate(rows)).toBe(false)
    })

    it('reorders FTB options by blank number and stores them as a manual basic save does', () => {
      component.convertToQuestionFormat(templateRows())
      const ftb = component.validUploadedValues[3]

      expect(ftb.editorState.options.map((o: any) => o.value.body)).toEqual(['name', 'the', 'was', 'and'])
      expect(ftb.editorState.options.map((o: any) => o.answer)).toEqual([true, true, true, true])
      expect(ftb.editorState.options.map((o: any) => o.value.value)).toEqual([0, 1, 2, 3])
      expect(ftb.choices.options).toEqual(ftb.editorState.options.map((o: any) => ({ value: o.value })))
      expect(ftb.answer).toBe('0,1,2,3')
      expect(component.getBlankLabel(true, 1)).toBe('Blank 2')
    })

    it('converts MCQ and MTF rows', () => {
      component.convertToQuestionFormat(templateRows())
      const [sca, mca, mtf] = component.validUploadedValues

      expect([sca.qType, sca.answer]).toEqual(['MCQ-SCA', '2'])
      expect([mca.qType, mca.answer]).toEqual(['MCQ-MCA', '0,1,2'])
      expect([mtf.qType, mtf.rhsChoices]).toEqual(['MTF', ['Sky', 'Water', 'Land']])
      expect(component.validateQuestions()).toEqual({ valid: true, message: '' })
    })

    it('keeps the identifier in the saved metadata, as basic uploads always have', () => {
      component.convertToQuestionFormat(templateRows())
      component.onCreateQuestions()
      expect(dialogRef.close).toHaveBeenCalledWith(expect.objectContaining({ action: 'CREATE', isOldTemplate: true }))
    })

    describe('rejects an FTB row', () => {
      const rejects = (row: any, reason: string) => {
        expect(component.validateTemplate([row])).toBe(false)
        expect(snackBarOpen.mock.calls[0][0]).toContain(`Question 4: ${reason}`)
      }

      it('with a "None" option', () => rejects(
        ftbRow(['the', 'Blank2'], ['name', 'Blank1'], ['was', 'Blank3'], ['and', 'None']),
        'every option must be assigned to a blank'))

      it('with an option that has no blank', () => rejects(
        ftbRow(['the', 'Blank2'], ['name', 'Blank1'], ['was', 'Blank3'], ['and', '']),
        'every option must be assigned to a blank'))

      it('with more options than blanks', () => rejects(
        ftbRow(['the', 'Blank2'], ['name', 'Blank1'], ['was', 'Blank3'], ['and', 'Blank4'], ['is', 'Blank4']),
        '4 blank(s) in the question but 5 option(s)'))

      it('with fewer options than blanks', () => rejects(
        ftbRow(['the', 'Blank2'], ['name', 'Blank1'], ['was', 'Blank3']),
        '4 blank(s) in the question but 3 option(s)'))

      it('with a blank assigned twice', () => rejects(
        ftbRow(['the', 'Blank2'], ['name', 'Blank2'], ['was', 'Blank3'], ['and', 'Blank4']),
        'each of Blank1 to Blank4 must be assigned to exactly one option'))

      it('with a blank number beyond the blanks in the question', () => rejects(
        ftbRow(['the', 'Blank2'], ['name', 'Blank1'], ['was', 'Blank3'], ['and', 'Blank5']),
        'each of Blank1 to Blank4 must be assigned to exactly one option'))
    })
  })

  it('still accepts the old MCQ template for a basic assessment', () => {
    const oldRow = { SR: '1', Question: 'Q?', Option1: 'A', IsOption1Correct: 'TRUE', Option2: 'B', IsOption2Correct: 'FALSE' }
    expect(component.validateTemplate([oldRow])).toBe(true)
    component.convertToQuestionFormat([oldRow])
    expect([component.validUploadedValues[0].qType, component.validUploadedValues[0].answer]).toEqual(['MCQ-SCA', '0'])
  })

  describe('advanced assessment', () => {
    beforeEach(() => {
      component.compatibilityLevel = NsAssessment.ECompatibilityLevel.ADVANCED
      component.assessmentData = { compatibilityLevel: NsAssessment.ECompatibilityLevel.ADVANCED }
    })

    it('does not reorder FTB options', () => {
      component.convertToQuestionFormat([ftbRow(['the', 'Blank2'], ['name', 'Blank1'], ['was', 'Blank3'], ['and', 'None'])])
      const ftb = component.validUploadedValues[0]

      expect(ftb.editorState.options.map((o: any) => o.value.body)).toEqual(['the', 'name', 'was', 'and'])
      expect(ftb.editorState.options.map((o: any) => o.answer)).toEqual(['B2', 'B1', 'B3', 'none'])
      expect(component.getBlankLabel('B2', 0)).toBe('Blank 2')
      expect(component.getBlankLabel('none', 3)).toBe('')
    })

    it('does not keep the identifier in the saved metadata', () => {
      component.convertToQuestionFormat([ftbRow(['the', 'Blank2'], ['name', 'Blank1'], ['was', 'Blank3'], ['and', 'Blank4'])])
      component.onCreateQuestions()
      expect(dialogRef.close).toHaveBeenCalledWith(expect.objectContaining({ isOldTemplate: false }))
    })
  })
});
