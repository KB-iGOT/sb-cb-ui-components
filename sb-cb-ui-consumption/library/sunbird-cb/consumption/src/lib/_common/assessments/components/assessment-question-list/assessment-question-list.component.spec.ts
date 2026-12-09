import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { MatDialog } from '@angular/material/dialog'
import { MatCheckboxModule } from '@angular/material/checkbox'

import { AssessmentQuestionListComponent } from './assessment-question-list.component';
import { AssessmentService } from '../../service/assessment.service'

describe('AssessmentQuestionListComponent', () => {
  let component: AssessmentQuestionListComponent;
  let fixture: ComponentFixture<AssessmentQuestionListComponent>;
  let readOnly: boolean;

  beforeEach(() => {
    readOnly = false;
    TestBed.configureTestingModule({
      declarations: [AssessmentQuestionListComponent],
      // The real checkbox, so a test can click it as the author does
      imports: [MatCheckboxModule],
      providers: [
        { provide: AssessmentService, useValue: { getReadOnly: () => readOnly, generateUUID: () => 'uuid' } },
        { provide: MatDialog, useValue: {} },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(AssessmentQuestionListComponent);
    component = fixture.componentInstance;
  });

  function render(questionData: any): HTMLElement {
    component.questionData = questionData;
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('should create', () => {
    render({ qType: 'MCQ-SCA', identifier: 'do_1' });
    expect(component).toBeTruthy();
  });

  describe('the AI Generated label', () => {
    const label = (element: HTMLElement) => element.querySelector('.ai-generated-tag');

    it('should show on a question generated with AI', () => {
      const element = render({ qType: 'MCQ-SCA', identifier: 'do_1', isAiGenerated: true });

      expect(label(element)?.textContent?.trim()).toBe('AI Generated');
    });

    it('should show when the flag comes back as text', () => {
      expect(label(render({ qType: 'MCQ-SCA', identifier: 'do_1', isAiGenerated: 'true' }))).not.toBeNull();
    });

    it('should not show on a question written by hand', () => {
      expect(label(render({ qType: 'MCQ-SCA', identifier: 'do_1' }))).toBeNull();
      expect(label(render({ qType: 'MCQ-SCA', identifier: 'do_1', isAiGenerated: false }))).toBeNull();
    });

    it('should still show when the assessment is read only and the actions are hidden', () => {
      readOnly = true;

      const element = render({ qType: 'MCQ-SCA', identifier: 'do_1', isAiGenerated: true });

      expect(element.querySelector('.question-actions')).toBeNull();
      expect(label(element)).not.toBeNull();
    });
  });

  describe('picking the question to delete along with others', () => {
    const checkbox = (element: HTMLElement) => element.querySelector('.select-question input') as HTMLInputElement | null;

    it('should report the pick without opening the question', () => {
      component.selectable = true;
      const element = render({ qType: 'MCQ-SCA', identifier: 'do_1' });
      const picks: boolean[] = [];
      component.selectedChange.subscribe((selected: boolean) => picks.push(selected));
      const expand = jest.spyOn(component.questionExpanded, 'emit');

      checkbox(element)?.click();

      expect(picks).toEqual([true]);
      expect(expand).not.toHaveBeenCalled();
    });

    it('should show whether the question is picked', () => {
      component.selectable = true;
      component.selected = true;

      expect(checkbox(render({ qType: 'MCQ-SCA', identifier: 'do_1' }))?.checked).toBe(true);
    });

    it('should only offer the pick where the list asks for it, and never when the assessment is read only', () => {
      expect(checkbox(render({ qType: 'MCQ-SCA', identifier: 'do_1' }))).toBeNull();

      readOnly = true;
      component.selectable = true;
      expect(checkbox(render({ qType: 'MCQ-SCA', identifier: 'do_1' }))).toBeNull();
    });
  });
});
