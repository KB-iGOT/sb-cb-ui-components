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
import { AiQuestionsPreviewComponent, IAiQuestionsPreviewResult } from '../ai-questions-preview/ai-questions-preview.component'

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

  describe('deleting several questions at once', () => {
    let emit: jest.SpyInstance;
    let snackBar: jest.SpyInstance;

    /** Opens a basic assessment whose section holds saved questions do_q0, do_q1 and do_q2. */
    beforeEach(() => {
      jest.spyOn((component as any).assessmentService, 'getAssessmentHierarchyData').mockReturnValue({
        compatibilityLevel: NsAssessment.ECompatibilityLevel.BASIC,
        children: [{ identifier: 'do_section', totalQuestions: 10, children: [0, 1, 2].map(n => ({ identifier: `do_q${n}`, qType: 'MCQ-SCA' })) }],
      });
      component.loadAssessmentData();
      emit = jest.spyOn(component.updateQuestion, 'emit');
      snackBar = jest.spyOn((component as any).snackBar, 'open').mockReturnValue(undefined);
    });

    /** Answers "are you sure" with the given choice, and hands back what it asked. */
    function confirmWith(answer: boolean): () => string {
      const open = jest.spyOn((component as any).dialog, 'open').mockReturnValue({ afterClosed: () => of(answer) } as any);
      return () => (open.mock.calls[0][1] as any).data.planeDescription;
    }
    const pick = (...indexes: number[]) => indexes.forEach(index => component.onQuestionSelectionChange(component.questionsList[index], true));
    const identifiers = () => component.questionsList.map(question => question.identifier);

    it('should delete the picked questions from the section in one update, once confirmed', () => {
      const asked = confirmWith(true);
      pick(0, 2);

      component.deleteSelectedQuestions();

      expect(asked()).toBe('Are you sure you want to delete the 2 selected questions? This action cannot be undone.');
      expect(emit).toHaveBeenCalledTimes(1);
      expect(emit).toHaveBeenCalledWith({
        sectionIdentifier: 'do_section', questionIdentifiers: ['do_q0', 'do_q2'], isDelete: true,
        deletedMessage: '2 questions deleted successfully',
      });
      expect(component.selectedQuestionsInList).toEqual([]);
    });

    it('should keep the questions, and the pick, when the author cancels', () => {
      confirmWith(false);
      pick(1);

      component.deleteSelectedQuestions();

      expect(emit).not.toHaveBeenCalled();
      expect(component.selectedQuestionsInList.map(question => question.identifier)).toEqual(['do_q1']);
    });

    it('should remove questions not yet saved from the list alone', () => {
      confirmWith(true);
      component.questionsList.push({ identifier: 'draft-1', qType: 'FTB' }, { identifier: 'draft-2', qType: 'MTF' });
      pick(3, 4);

      component.deleteSelectedQuestions();

      expect(emit).not.toHaveBeenCalled();
      expect(identifiers()).toEqual(['do_q0', 'do_q1', 'do_q2']);
      expect(snackBar).toHaveBeenCalledWith('2 questions removed');
    });

    it('should count questions not yet saved in the message when saved ones go with them', () => {
      confirmWith(true);
      component.questionsList.push({ identifier: 'draft-1', qType: 'FTB' });
      pick(1, 3);

      component.deleteSelectedQuestions();

      expect(identifiers()).toEqual(['do_q0', 'do_q1', 'do_q2']);
      expect(emit).toHaveBeenCalledWith(expect.objectContaining({
        questionIdentifiers: ['do_q1'], deletedMessage: '2 questions deleted successfully',
      }));
    });

    it('should close an open question, as the ones below a deleted question move up', () => {
      confirmWith(true);
      component.onQuestionExpanded(2);
      pick(0);

      component.deleteSelectedQuestions();

      expect(component.expandedQuestionIndex).toBeNull();
    });

    it('should pick every question, or none, and tell when only some are picked', () => {
      component.selectAllQuestions(true);
      expect([component.allQuestionsSelected, component.someQuestionsSelected]).toEqual([true, false]);

      component.onQuestionSelectionChange(component.questionsList[0], false);
      expect([component.allQuestionsSelected, component.someQuestionsSelected]).toEqual([false, true]);

      component.selectAllQuestions(false);
      expect([component.allQuestionsSelected, component.someQuestionsSelected]).toEqual([false, false]);
    });

    it('should forget the pick when the section\'s questions load again', () => {
      pick(0, 1);

      component.reloadAssessmentData();

      expect(component.selectedQuestionsInList).toEqual([]);
    });

    it('should do nothing until a question is picked', () => {
      const open = jest.spyOn((component as any).dialog, 'open');

      component.deleteSelectedQuestions();

      expect(open).not.toHaveBeenCalled();
    });

    it('should offer the bulk delete above the list, counting the picked questions', () => {
      fixture.detectChanges();
      const element: HTMLElement = fixture.nativeElement;
      const button = () => element.querySelector('.questions-list-head .delete-selected-btn') as HTMLButtonElement;
      const label = () => (button().textContent || '').replace(/\s+/g, ' ').trim();

      expect(element.querySelector('.questions-list-head .questions-title')?.textContent).toBe('Questions (3)');
      expect([label(), button().disabled]).toEqual(['delete Delete selected', true]);

      pick(0, 2);
      fixture.detectChanges();

      expect([label(), button().disabled]).toEqual(['delete Delete selected (2)', false]);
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

    /** Generates the questions, then makes the given choice in the review: adding them unless told otherwise. */
    function generate(assessmentData: any, response: any = generated, choice: IAiQuestionsPreviewResult | null = { action: 'ADD' }) {
      component.assessmentData = assessmentData
      component.questionsList = []
      jest.spyOn((component as any).dialog, 'open').mockImplementation(((dialog: any) => ({
        afterClosed: () => of(dialog === AiQuestionsPreviewComponent ? choice : { request: {}, response })
      })) as any)
      jest.spyOn((component as any).snackBar, 'open').mockReturnValue(undefined)
      const emit = jest.spyOn(component.updateQuestion, 'emit')
      component.onGenerateAIQuestions()
      return emit
    }
    const previewDialog = () => ((component as any).dialog.open as jest.Mock).mock.calls
      .find(([dialog]) => dialog === AiQuestionsPreviewComponent)
    const previewBodies = () => previewDialog()[1].data.questions.map((question: any) => question.body)

    it('should show the questions for review before adding any, and not let them be dismissed by accident', () => {
      generate({ compatibilityLevel: 5, children: [{ identifier: 'do_section' }] })

      const [, config] = previewDialog()
      expect(previewBodies()).toEqual(['<p>Question 1</p>', '<p>Question 2</p>'])
      expect(config.data).toEqual(expect.objectContaining({ duplicates: [], skipped: [], overLimitCount: 0, isQuestionWeightage: false }))
      expect(config.disableClose).toBe(true)
    })

    it('should tag the questions with their level for a question weightage assessment', () => {
      generate({
        compatibilityLevel: NsAssessment.ECompatibilityLevel.ADVANCED, assessmentType: NsAssessment.EAssessmentType.QUESTION_WEIGHTAGE,
        children: [{ identifier: 'do_section' }]
      })

      expect(previewDialog()[1].data.isQuestionWeightage).toBe(true)
    })

    it('should say why a generated question could not be used, apart from those the section has no room for', () => {
      component.basicAssessmentForm.patchValue({ totalQuestions: 1 })
      const withInvalid = {
        assessment_data: {
          questions: {
            ...generated.assessment_data.questions,
            'Multi-Choice Question': [{
              question_id: 'MCA_001', question_type: 'MULTICHOICE', question_text: 'Pick two',
              options: [{ text: 'a', index: 0 }, { text: 'b', index: 1 }], correct_option_index: [0],
            }],
          }
        }
      }

      const emit = generate({ compatibilityLevel: NsAssessment.ECompatibilityLevel.BASIC, children: [{ identifier: 'do_section' }] }, withInvalid)

      expect(previewDialog()[1].data).toEqual(expect.objectContaining({
        skipped: [{ text: 'Pick two', reason: 'It needs at least two correct options.' }],
        overLimitCount: 1,
      }))
      expect((emit.mock.calls[0][0] as any).savedMessage).toBe('1 question saved successfully. 2 could not be added.')
    })

    it('should add nothing when only the CSV is downloaded', () => {
      const emit = generate({ compatibilityLevel: 5, children: [{ identifier: 'do_section' }] }, generated, { action: 'DOWNLOAD' })

      expect(previewDialog()).toBeDefined()
      expect(emit).not.toHaveBeenCalled()
    })

    it('should add nothing when the review is cancelled', () => {
      // A cancelled dialog closes with nothing
      const emit = generate({ compatibilityLevel: 5, children: [{ identifier: 'do_section' }] }, generated, null)

      expect(emit).not.toHaveBeenCalled()
    })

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

      it('should list them in the review instead of adding them again, whichever section holds them', () => {
        const emit = generate({
          compatibilityLevel: 5, children: [
            { identifier: 'do_section', children: [] },
            { identifier: 'do_other', children: [{ identifier: 'do_q1', name: '<p>question  1.</p>' }] },
          ]
        })

        expect(savedBodies(emit)).toEqual(['<p>Question 2</p>'])
        expect(previewBodies()).toEqual(['<p>Question 2</p>'])
        expect(previewDialog()[1].data.duplicates).toEqual([{ text: 'Question 1', qType: 'MCQ-SCA' }])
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
        expect(previewDialog()[1].data.duplicates).toEqual([{ text: 'Question 1', qType: 'MCQ-SCA' }])
      })

      it('should save nothing and only list them in the review when every question is already added', () => {
        const emit = generate({
          compatibilityLevel: 5, children: [{
            identifier: 'do_section', children: [
              { identifier: 'do_q1', name: '<p>Question 1</p>' }, { identifier: 'do_q2', name: '<p>Question 2</p>' },
            ]
          }]
        })

        expect(emit).not.toHaveBeenCalled()
        expect(previewDialog()[1].data.questions).toEqual([])
        expect(previewDialog()[1].data.duplicates.length).toBe(2)
        expect((component as any).snackBar.open).not.toHaveBeenCalled()
      })

      it('should list none when nothing repeats', () => {
        generate({ compatibilityLevel: 5, children: [{ identifier: 'do_section', children: ['do_q1'] }] })

        expect(previewDialog()[1].data.duplicates).toEqual([])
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
