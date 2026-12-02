import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing'
import { RouterTestingModule } from '@angular/router/testing'
import { TranslateModule } from '@ngx-translate/core'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog'
import { MatSnackBarRef, MAT_SNACK_BAR_DATA } from '@angular/material/snack-bar'
import { DatePipe } from '@angular/common'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { of } from 'rxjs'

import { AssessmentSessionsComponent } from './assessment-sessions.component';
import { NsAssessment } from '../../service/assessment.model'
import { AiDuplicateQuestionsModalComponent } from '../ai-duplicate-questions-modal/ai-duplicate-questions-modal.component'

describe('AssessmentSessionsComponent', () => {
  let component: AssessmentSessionsComponent;
  let fixture: ComponentFixture<AssessmentSessionsComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ AssessmentSessionsComponent ],
      imports: [ HttpClientTestingModule, RouterTestingModule, TranslateModule.forRoot(), NoopAnimationsModule ],
      providers: [
        DatePipe,
        { provide: 'environment', useValue: {} },
        { provide: MatDialogRef, useValue: {} },
        { provide: MAT_DIALOG_DATA, useValue: {} },
        { provide: MatSnackBarRef, useValue: {} },
        { provide: MAT_SNACK_BAR_DATA, useValue: {} },
      ],
      schemas: [ NO_ERRORS_SCHEMA ],
    });
    fixture = TestBed.createComponent(AssessmentSessionsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  describe('the number of questions being added', () => {
    const questions = (count: number) => Array.from({ length: count }, (_, n) => ({ identifier: `do_q${n}`, qType: 'MCQ-SCA' }));

    function load(assessmentData: any) {
      jest.spyOn((component as any).assessmentService, 'getAssessmentHierarchyData').mockReturnValue(assessmentData);
      component.loadAssessmentData();
    }

    it('should not drop below the questions already in a single section assessment', () => {
      load({ compatibilityLevel: NsAssessment.ECompatibilityLevel.BASIC, children: [{ identifier: 'do_section', totalQuestions: 15, children: questions(10) }] });
      const total = component.basicAssessmentForm.get('totalQuestions')!;

      total.setValue(5);
      expect(total.getError('totalBelowAdded')).toEqual({ added: 10 });

      total.setValue(10);
      expect(total.valid).toBe(true);
    });

    it('should not drop below the questions already in the selected section', () => {
      load({ compatibilityLevel: NsAssessment.ECompatibilityLevel.BASIC, scoreCutoffType: 'SectionLevel', children: [
        { identifier: 'do_a', name: 'A', totalQuestions: 4, children: questions(2) },
        { identifier: 'do_b', name: 'B', totalQuestions: 8, children: questions(6) },
      ] });
      component.selectBasicSection(1);
      const total = component.currentBasicSectionGroup.get('totalQuestions')!;

      total.setValue(5);
      expect(total.getError('totalBelowAdded')).toEqual({ added: 6 });

      total.setValue(6);
      expect(total.valid).toBe(true);
    });

    it('should count a question not yet saved, and be re-checked once it is removed', () => {
      load({ compatibilityLevel: NsAssessment.ECompatibilityLevel.BASIC, children: [{ identifier: 'do_section', totalQuestions: 3, children: questions(2) }] });
      component.questionsList.push({ identifier: 'draft', qType: 'MCQ-SCA' });
      const total = component.basicAssessmentForm.get('totalQuestions')!;
      total.setValue(2);
      expect(total.getError('totalBelowAdded')).toEqual({ added: 3 });
      jest.spyOn((component as any).snackBar, 'open').mockReturnValue(undefined);

      component.onQuestionDeleted({ questionData: { identifier: 'draft' }, questionIndex: 3 });

      expect(total.valid).toBe(true);
    });
  });

  describe('generating questions with AI', () => {
    const generated = {
      assessment_data: {
        questions: {
          'Multiple Choice Question': [1, 2].map(n => ({
            question_id: `MCQ_00${n}`, question_type: 'MCQ', question_text: `Question ${n}`,
            options: [{ text: 'a', index: 0 }, { text: 'b', index: 1 }], correct_option_index: 0,
          }))
        }
      }
    }

    function generate(assessmentData: any, response: any = generated) {
      component.assessmentData = assessmentData
      component.questionsList = []
      jest.spyOn((component as any).dialog, 'open').mockReturnValue({ afterClosed: () => of({ request: {}, response }) } as any)
      jest.spyOn((component as any).snackBar, 'open').mockReturnValue(undefined)
      const emit = jest.spyOn(component.updateQuestion, 'emit')
      component.onGenerateAIQuestions()
      return emit
    }

    it('should save the generated questions to the section the way a single question is saved', () => {
      const emit = generate({ compatibilityLevel: 5, children: [{ identifier: 'do_section' }] })

      const event: any = emit.mock.calls[0][0]
      expect(event.sectionIdentifier).toBe('do_section')
      expect(Object.values(event.changedData).map((node: any) => [node.isNew, node.metadata.qType, node.metadata.answer]))
        .toEqual([[true, 'MCQ-SCA', '0'], [true, 'MCQ-SCA', '0']])
      expect(event.savedMessage).toBe('2 questions saved successfully')
    })

    it('should save no more than the section is set to hold', () => {
      component.basicAssessmentForm.patchValue({ totalQuestions: 1 })

      const emit = generate({ compatibilityLevel: 6, children: [{ identifier: 'do_section' }] })

      const event: any = emit.mock.calls[0][0]
      expect(Object.keys(event.changedData).length).toBe(1)
      expect(event.savedMessage).toBe('1 question saved successfully. 1 could not be added.')
    })

    describe('questions the assessment already has', () => {
      const savedBodies = (emit: jest.SpyInstance) => Object.values((emit.mock.calls[0][0] as any).changedData).map((node: any) => node.metadata.body)
      const duplicatesDialog = () => ((component as any).dialog.open as jest.Mock).mock.calls
        .find(([dialog]) => dialog === AiDuplicateQuestionsModalComponent)

      it('should list them instead of adding them again, whichever section holds them', () => {
        const emit = generate({
          compatibilityLevel: 5, children: [
            { identifier: 'do_section', children: [] },
            { identifier: 'do_other', children: [{ identifier: 'do_q1', name: '<p>question  1.</p>' }] },
          ]
        })

        expect(savedBodies(emit)).toEqual(['<p>Question 2</p>'])
        expect(duplicatesDialog()[1].data).toEqual({ questions: [{ text: 'Question 1', qType: 'MCQ-SCA' }], addedCount: 1 })
      })

      it('should not let them use up the room the section has for new questions', () => {
        // One place left; Question 1 comes first but is already there, so Question 2 takes it
        component.basicAssessmentForm.patchValue({ totalQuestions: 1 })

        const emit = generate({
          compatibilityLevel: NsAssessment.ECompatibilityLevel.BASIC, children: [
            { identifier: 'do_section', children: [{ identifier: 'do_q1', name: '<p>Question 1</p>' }] },
          ]
        })

        expect(savedBodies(emit)).toEqual(['<p>Question 2</p>'])
        expect((emit.mock.calls[0][0] as any).savedMessage).toBe('1 question saved successfully')
      })

      it('should list a question generated twice once it is being added', () => {
        const twice = {
          assessment_data: {
            questions: {
              'Multiple Choice Question': ['MCQ_001', 'MCQ_002'].map(id => ({
                question_id: id, question_type: 'MCQ', question_text: 'Question 1',
                options: [{ text: 'a', index: 0 }, { text: 'b', index: 1 }], correct_option_index: 0,
              }))
            }
          }
        }

        const emit = generate({ compatibilityLevel: 5, children: [{ identifier: 'do_section' }] }, twice)

        expect(savedBodies(emit)).toEqual(['<p>Question 1</p>'])
        expect(duplicatesDialog()[1].data.questions).toEqual([{ text: 'Question 1', qType: 'MCQ-SCA' }])
      })

      it('should save nothing and only show the list when every question is already added', () => {
        const emit = generate({
          compatibilityLevel: 5, children: [{
            identifier: 'do_section', children: [
              { identifier: 'do_q1', name: '<p>Question 1</p>' }, { identifier: 'do_q2', name: '<p>Question 2</p>' },
            ]
          }]
        })

        expect(emit).not.toHaveBeenCalled()
        expect(duplicatesDialog()[1].data.addedCount).toBe(0)
        expect((component as any).snackBar.open).not.toHaveBeenCalled()
      })

      it('should not open the list when nothing repeats', () => {
        generate({ compatibilityLevel: 5, children: [{ identifier: 'do_section', children: ['do_q1'] }] })

        expect(duplicatesDialog()).toBeUndefined()
      })
    })

    it('should ask for the section to be saved before generating', () => {
      const emit = generate({ compatibilityLevel: 5, children: [{}] })

      expect((component as any).snackBar.open).toHaveBeenCalledWith('Save the section before generating questions.')
      expect((component as any).dialog.open).not.toHaveBeenCalled()
      expect(emit).not.toHaveBeenCalled()
    })
  })
})
