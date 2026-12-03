import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing'

import { AssessmentService } from './assessment.service';
import { NsAssessment } from './assessment.model';

describe('AssessmentService', () => {
  let service: AssessmentService;
  let httpMock: HttpTestingController;

  const createReq = {
    request: { questionset: { primaryCategory: NsAssessment.EAssessmentPrimaryCategory.FINAL_ASSESSMENT } },
  };
  const cqfCreateReq = {
    request: { questionset: { primaryCategory: NsAssessment.EAssessmentPrimaryCategory.CQF_ASSESSMENT } },
  };
  const hierarchyReq = {
    request: {
      data: {
        nodesModified: {},
        hierarchy: {
          'section-1': { root: false, children: [] },
          'qs-1': { root: true, children: ['section-1'] },
        },
      },
    },
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: 'environment', useValue: {} }],
    });
    service = TestBed.inject(AssessmentService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should tell a comprehensive assessment only by its course category', () => {
    service.setContextCategory(NsAssessment.EAssessmentContextCategory.COMPREHENSIVE_ASSESSMENT);
    expect(service.isComprehensiveAssessment()).toBe(true);

    service.setContextCategory(NsAssessment.EAssessmentContextCategory.PRELIMINARY_ASSESSMENT);
    expect(service.isComprehensiveAssessment()).toBe(false);

    service.setContextCategory(undefined as any);
    expect(service.getContextCategory()).toBe('');
    expect(service.isComprehensiveAssessment()).toBe(false);
  });

  describe('removing questions from the hierarchy', () => {
    beforeEach(() => {
      jest.spyOn(service, 'getAssessmentHierarchyData').mockReturnValue({
        identifier: 'qs-1', name: 'Quiz',
        children: [
          { identifier: 'do_a', children: [{ identifier: 'do_q0' }, { identifier: 'do_q1' }, { identifier: 'do_q2' }] },
          { identifier: 'do_b', children: [{ identifier: 'do_q3' }] },
        ],
      });
    });

    it('should leave out every question named, in one request', () => {
      const hierarchy = service.deleteQuestionHierarchyRequest(['do_q0', 'do_q2'], 'do_a').request.data.hierarchy;

      expect(hierarchy).toEqual({
        'qs-1': { name: 'Quiz', root: true, children: ['do_a', 'do_b'] },
        do_a: { children: ['do_q1'] },
        do_b: { children: ['do_q3'] },
      });
    });

    it('should still take a single question', () => {
      const hierarchy = service.deleteQuestionHierarchyRequest('do_q1', 'do_a').request.data.hierarchy;

      expect(hierarchy.do_a).toEqual({ children: ['do_q0', 'do_q2'] });
    });
  });

  describe('for a normal assessment', () => {
    it('should create through the question set create', () => {
      service.createAssessment(createReq).subscribe();

      const req = httpMock.expectOne('apis/proxies/v8/questionset/v1/create');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(createReq);
      req.flush({});
    });

    it('should update through the question set hierarchy update', () => {
      service.updateAssessment(hierarchyReq).subscribe();

      const req = httpMock.expectOne('apis/proxies/v8/questionset/v1/hierarchy/update');
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual(hierarchyReq);
      req.flush({});
    });
  });

  describe('for a comprehensive assessment', () => {
    beforeEach(() => {
      service.setContextCategory(NsAssessment.EAssessmentContextCategory.COMPREHENSIVE_ASSESSMENT);
    });

    it('should create through the CA wrapper, with the payload unchanged', () => {
      service.createAssessment(createReq).subscribe();

      const req = httpMock.expectOne('apis/proxies/v8/ca/questionset/v1/create');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(createReq);
      req.flush({});
    });

    it('should update through the CA hierarchy wrapper, with the payload unchanged', () => {
      service.updateAssessment(hierarchyReq).subscribe();

      const req = httpMock.expectOne('apis/proxies/v8/ca/questionset/v1/hierarchy/update');
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual(hierarchyReq);
      req.flush({});
    });
  });

  describe('for a CQF assessment', () => {
    it('should keep the CQF endpoints', () => {
      service.createAssessment(cqfCreateReq).subscribe();
      service.updateAssessment(hierarchyReq).subscribe();

      httpMock.expectOne('apis/proxies/v8/cqfquestionset/questionset/create').flush({});
      httpMock.expectOne('apis/proxies/v8/cqfquestionset/questionset/update').flush({});
    });

    it('should keep the CQF endpoints even under the comprehensive course category', () => {
      service.setContextCategory(NsAssessment.EAssessmentContextCategory.COMPREHENSIVE_ASSESSMENT);
      service.createAssessment(cqfCreateReq).subscribe();
      service.updateAssessment(hierarchyReq).subscribe();

      httpMock.expectOne('apis/proxies/v8/cqfquestionset/questionset/create').flush({});
      httpMock.expectOne('apis/proxies/v8/cqfquestionset/questionset/update').flush({});
    });
  });
});
