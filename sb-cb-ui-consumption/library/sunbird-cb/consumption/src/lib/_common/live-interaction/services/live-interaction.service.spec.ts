import { TestBed } from '@angular/core/testing'
import { HTTP_INTERCEPTORS, HttpHandler, HttpInterceptor, HttpRequest, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { LIVE_INTERACTION_CONFIG } from '../constants/live-interaction.constants'
import { LiQuestion, LiQuestionGroup } from '../models/live-interaction.model'
import { LiveInteractionApiError, LiveInteractionService, toApiQuestion } from './live-interaction.service'

/** Stands in for the portal's interceptor, which adds the user's auth to portal API calls */
class PortalAuthInterceptor implements HttpInterceptor {
  intercept(req: HttpRequest<any>, next: HttpHandler) {
    return next.handle(req.clone({ setHeaders: { 'x-authenticated-user-token': 'user-token' } }))
  }
}

describe('LiveInteractionService', () => {
  const envelope = (id: string, result: any) => ({
    id,
    ver: 'v1',
    ts: '2026-11-26T10:00:00Z',
    params: { msgid: '5e3a', status: 'SUCCESSFUL', err: null, errmsg: null },
    responseCode: 'OK',
    result,
  })
  const lockedBody = {
    id: 'api.rts.error',
    ver: 'v1',
    ts: '2026-11-26T10:00:00Z',
    params: { msgid: '5e3a', status: 'FAILED', err: 'RTS_GROUP_LOCKED', errmsg: null },
    responseCode: 'RTS_GROUP_LOCKED',
    result: {},
  }

  const gradedSingle: LiQuestion = {
    type: 'SINGLE',
    mode: 'GRADED',
    text: 'In the Tree of Fulfilment, which is primarily an Outer Fruit?',
    options: [{ id: 'o1', text: 'Wealth & resources for the family' }, { id: 'o2', text: 'Inner peace of mind' }],
    correctOptionIds: ['o1'],
  }
  const gradedMulti: LiQuestion = {
    type: 'MULTI',
    mode: 'GRADED',
    text: 'Select all the Inner Fruits of right action.',
    options: [{ id: 'o1', text: 'Peace of mind' }, { id: 'o2', text: 'Quiet satisfaction' }, { id: 'o3', text: 'Public recognition' }],
    correctOptionIds: ['o1', 'o2'],
  }
  const poll: LiQuestion = {
    type: 'SINGLE',
    mode: 'POLL',
    text: 'How ready do you feel?',
    options: [{ id: 'o1', text: 'Very ready' }, { id: 'o2', text: 'Not yet' }],
  }
  const wordCloud: LiQuestion = { type: 'WORD_CLOUD', text: '3 most important inner excellence characteristics', maxChars: 20 }
  const openEnded: LiQuestion = { type: 'TEXT', text: 'In one line - how will you bring inner excellence to your role?', maxChars: 100 }

  const group: LiQuestionGroup = {
    programId: 'do_P1',
    sessionId: 'S1',
    batchId: null,
    title: 'Design Understanding',
    description: 'Session check-in',
    questions: [gradedSingle, gradedMulti, poll, wordCloud, openEnded],
  }

  let service: LiveInteractionService
  let httpMock: HttpTestingController

  const setUp = (providers: any[] = []) => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        { provide: HTTP_INTERCEPTORS, useClass: PortalAuthInterceptor, multi: true },
        ...providers,
      ],
    })
    service = TestBed.inject(LiveInteractionService)
    httpMock = TestBed.inject(HttpTestingController)
  }

  afterEach(() => httpMock.verify())

  describe('createGroup', () => {
    beforeEach(() => setUp())

    it('should post the form with all its questions in one call, through the portal interceptors', () => {
      let result: any
      service.createGroup(group).subscribe(r => result = r)

      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/question-group')
      expect(req.request.method).toBe('POST')
      const { batchId, ...request } = group
      expect(req.request.body).toEqual({ request })
      expect(req.request.headers.get('x-authenticated-user-token')).toBe('user-token')
      const saved = { questionId: 'q-1', type: 'TEXT', mode: null, text: 'Why?', questionImageUrl: null, options: [],
        correctOptionIds: [], maxChars: 100 }
      req.flush(envelope('api.rts.group.create', {
        groupId: 'do_A',
        programId: 'do_P1',
        sessionId: 'S1',
        batchId: null,
        questionCount: 5,
        updatedOn: '2026-11-26T10:00:00Z',
        questions: [saved],
      }))

      expect(result).toEqual({
        groupId: 'do_A',
        programId: 'do_P1',
        sessionId: 'S1',
        batchId: null,
        questionCount: 5,
        updatedOn: '2026-11-26T10:00:00Z',
        questions: [saved],
      })
    })

    it('should leave out the batch, and send an empty description, when none are given', () => {
      const { batchId, description, ...rest } = group
      let result: any
      service.createGroup(rest).subscribe(r => result = r)

      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/question-group')
      expect('batchId' in req.request.body.request).toBe(false)
      expect(req.request.body.request.description).toBe('')
      req.flush(envelope('api.rts.questiongroup.create', { groupId: 'do_A' }))
      expect(result.questions).toEqual([])
    })

    it('should send the batch id from the Program Coordinator flow', () => {
      service.createGroup({ ...group, batchId: 'batch-1' }).subscribe()

      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/question-group')
      expect(req.request.body.request.batchId).toBe('batch-1')
      req.flush(envelope('api.rts.questiongroup.create', { groupId: 'do_A' }))
    })
  })

  describe('updateGroup', () => {
    beforeEach(() => setUp())

    it('should put the title, description, updatedOn and the whole question list', () => {
      let result: any
      service.updateGroup('do_P1', 'do_A', {
        title: 'Design Understanding v2',
        description: 'Session check-in',
        updatedOn: '2026-11-26T10:00:00Z',
        questions: [gradedSingle, gradedMulti],
      }).subscribe(r => result = r)

      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/program/do_P1/question-group/do_A')
      expect(req.request.method).toBe('PUT')
      expect(req.request.body).toEqual({
        request: {
          title: 'Design Understanding v2',
          description: 'Session check-in',
          updatedOn: '2026-11-26T10:00:00Z',
          questions: [gradedSingle, gradedMulti],
        },
      })
      req.flush(envelope('api.rts.questiongroup.update', { groupId: 'do_A', questionCount: 2, updatedOn: '2026-11-26T10:05:00Z' }))

      expect(result).toEqual({ groupId: 'do_A', questionCount: 2, updatedOn: '2026-11-26T10:05:00Z' })
    })

    it('should send an empty updatedOn and description when none are given', () => {
      service.updateGroup('do_P1', 'do_A', { title: 'T', questions: [poll] }).subscribe()

      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/program/do_P1/question-group/do_A')
      expect(req.request.body.request.updatedOn).toBe('')
      expect(req.request.body.request.description).toBe('')
      req.flush(envelope('api.rts.questiongroup.update', { groupId: 'do_A' }))
    })

    it('should encode the ids in the path', () => {
      service.updateGroup('do P/1', 'do#A', { title: 'T', questions: [poll] }).subscribe()

      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/program/do%20P%2F1/question-group/do%23A')
      req.flush(envelope('api.rts.questiongroup.update', { groupId: 'do#A' }))
    })

    it('should fail with a locked error when the group is locked', () => {
      let error: any
      service.updateGroup('do_P1', 'do_A', { title: 'T', questions: [poll] }).subscribe({ error: e => error = e })

      httpMock.expectOne('apis/proxies/v8/rts/v1/program/do_P1/question-group/do_A')
        .flush(lockedBody, { status: 409, statusText: 'Conflict' })

      expect(error).toBeInstanceOf(LiveInteractionApiError)
      expect(error.code).toBe('RTS_GROUP_LOCKED')
      expect(error.status).toBe(409)
      expect(error.isGroupLocked).toBe(true)
    })
  })

  describe('readGroup', () => {
    beforeEach(() => setUp())

    const read = {
      groupId: 'do_A', programId: 'do_P1', sessionId: 'S1', batchId: null, title: 'Warm up', status: 'ACTIVE',
      createdOn: '2026-11-26T10:00:00Z', updatedOn: '2026-11-26T10:05:00Z', locked: false, questionCount: 2,
      questions: [
        { questionId: 'q-1', type: 'SINGLE', mode: 'GRADED', text: 'Sky?', options: [{ id: 'o1', text: 'Blue', imageUrl: null }], correctOptionIds: ['o1'] },
        { questionId: 'q-2', type: 'TEXT', text: 'Why?', maxChars: 180 },
      ],
    }

    it('should get the form with its questions, for the session', () => {
      let result: any
      service.readGroup('do_P1', 'do_A', 'S1').subscribe(r => result = r)
      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/program/do_P1/question-group/do_A?sessionId=S1')
      expect(req.request.method).toBe('GET')
      req.flush(envelope('api.rts.questiongroup.read', read))
      expect(result).toEqual(read)
    })

    it('should leave out the session when not given, and default the questions', () => {
      let result: any
      service.readGroup('do_P1', 'do_A').subscribe(r => result = r)
      httpMock.expectOne('apis/proxies/v8/rts/v1/program/do_P1/question-group/do_A')
        .flush(envelope('api.rts.questiongroup.read', { groupId: 'do_A', programId: 'do_P1', title: 'Empty' }))
      expect(result).toEqual({ groupId: 'do_A', programId: 'do_P1', title: 'Empty', questionCount: 0, questions: [] })
    })

    it('should fail with the API error (e.g. 403 when not a content creator)', () => {
      let failed: any
      service.readGroup('do_P1', 'do_A').subscribe({ error: error => failed = error })
      httpMock.expectOne('apis/proxies/v8/rts/v1/program/do_P1/question-group/do_A')
        .flush({ params: { status: 'FAILED', err: 'RTS_FORBIDDEN' }, responseCode: 'RTS_FORBIDDEN' }, { status: 403, statusText: 'Forbidden' })
      expect(failed).toBeInstanceOf(LiveInteractionApiError)
      expect(failed.status).toBe(403)
    })
  })

  describe('searchGroups', () => {
    beforeEach(() => setUp())

    const item = {
      groupId: 'do_A',
      programId: 'do_P1',
      sessionId: 'S1',
      title: 'Design Understanding',
      createdBy: 'u_cc1',
      createdByName: 'Creator',
      createdOn: '2026-11-26T10:00:00Z',
      questionCount: 5,
      responseCount: 42,
      locked: true,
    }

    it('should post the filter, query and page and return the page', () => {
      let result: any
      service.searchGroups({ filter: 'MY_ORG', query: 'design', page: 2, limit: 10 }).subscribe(r => result = r)

      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/question-group/search')
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual({ request: { filter: 'MY_ORG', query: 'design', page: 2, limit: 10 } })
      req.flush(envelope('api.rts.questiongroup.search', { totalCount: 231, items: [item] }))

      expect(result).toEqual({ totalCount: 231, items: [item] })
    })

    it('should ask for the first page of 10 with no query by default', () => {
      service.searchGroups({ filter: 'MY_ORG' }).subscribe()

      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/question-group/search')
      expect(req.request.body).toEqual({ request: { filter: 'MY_ORG', query: '', page: 0, limit: 10 } })
      req.flush(envelope('api.rts.questiongroup.search', { totalCount: 0, items: [] }))
    })

    it('should return an empty page when the result has no items', () => {
      let result: any
      service.searchGroups({ filter: 'MY_ORG' }).subscribe(r => result = r)

      httpMock.expectOne('apis/proxies/v8/rts/v1/question-group/search').flush(envelope('api.rts.questiongroup.search', {}))

      expect(result).toEqual({ totalCount: 0, items: [] })
    })
  })

  describe('failures', () => {
    beforeEach(() => setUp())

    it('should fail when a 200 carries a failed status', () => {
      let error: any
      service.searchGroups({ filter: 'MY_ORG' }).subscribe({ error: e => error = e })

      httpMock.expectOne('apis/proxies/v8/rts/v1/question-group/search').flush({
        ...envelope('api.rts.questiongroup.search', {}),
        params: { msgid: '5e3a', status: 'FAILED', err: 'RTS_BAD_FILTER', errmsg: null },
        responseCode: 'CLIENT_ERROR',
      })

      expect(error).toBeInstanceOf(LiveInteractionApiError)
      expect(error.code).toBe('RTS_BAD_FILTER')
      expect(error.status).toBe(200)
      expect(error.isGroupLocked).toBe(false)
    })

    it('should fail with the response code when the error body has no err', () => {
      let error: any
      service.createGroup(group).subscribe({ error: e => error = e })

      httpMock.expectOne('apis/proxies/v8/rts/v1/question-group').flush(
        { params: { status: 'FAILED', err: null }, responseCode: 'SERVER_ERROR' }, { status: 500, statusText: 'Server Error' })

      expect(error.code).toBe('SERVER_ERROR')
      expect(error.status).toBe(500)
    })

    it('should fail as unknown when there is no body at all', () => {
      let error: any
      service.createGroup(group).subscribe({ error: e => error = e })

      httpMock.expectOne('apis/proxies/v8/rts/v1/question-group').error(new ProgressEvent('error'), { status: 0 })

      expect(error.code).toBe('UNKNOWN')
      expect(error.status).toBe(0)
    })
  })

  describe('config', () => {
    it('should use the api base the host provides', () => {
      setUp([{ provide: LIVE_INTERACTION_CONFIG, useValue: { apiBase: '/rts-proxy/v1/' } }])

      service.searchGroups({ filter: 'MY_ORG' }).subscribe()

      httpMock.expectOne('/rts-proxy/v1/question-group/search')
        .flush(envelope('api.rts.questiongroup.search', { totalCount: 0, items: [] }))
    })
  })

  describe('toApiQuestion', () => {
    it('should send a graded choice question as it is', () => {
      expect(toApiQuestion(gradedSingle)).toEqual(gradedSingle)
      expect(toApiQuestion(gradedMulti)).toEqual(gradedMulti)
    })

    it('should leave out correct answers on a poll', () => {
      expect(toApiQuestion({ ...poll, correctOptionIds: ['o1'] })).toEqual(poll)
    })

    it('should treat a choice question without a mode as graded', () => {
      const { mode, ...noMode } = gradedSingle
      expect(toApiQuestion(noMode).mode).toBe('GRADED')
    })

    it('should drop correct answers that point at a removed option', () => {
      const question = { ...gradedMulti, options: (gradedMulti.options || []).slice(0, 1), correctOptionIds: ['o1', 'o2'] }
      expect(toApiQuestion(question).correctOptionIds).toEqual(['o1'])
    })

    it('should leave out choice fields on open ended and word cloud questions', () => {
      const switched: LiQuestion = { ...gradedSingle, type: 'TEXT', maxChars: 100 }
      expect(toApiQuestion(switched)).toEqual({ type: 'TEXT', text: gradedSingle.text, maxChars: 100 })
    })

    it('should default max characters to 180', () => {
      expect(toApiQuestion({ type: 'WORD_CLOUD', text: 'Words' }).maxChars).toBe(180)
    })

    it('should send only the id and text of each option', () => {
      const question: any = { ...poll, options: [{ id: 'o1', text: 'A', isCorrect: true }, { id: 'o2', text: 'B' }] }
      expect(toApiQuestion(question).options).toEqual([{ id: 'o1', text: 'A' }, { id: 'o2', text: 'B' }])
    })

    it('should send an option image in imageUrl and its text as plain text', () => {
      const question: any = { ...poll, options: [
        { id: 'o1', text: 'Mission &amp; Karmayogi<img src="https://host/a.jpg?x=1&amp;y=2" alt="">' },
        { id: 'o2', text: '<img src="https://host/b.jpg" alt="">' },
        { id: 'o3', text: 'Skill India' },
      ] }
      expect(toApiQuestion(question).options).toEqual([
        { id: 'o1', text: 'Mission & Karmayogi', imageUrl: 'https://host/a.jpg?x=1&y=2' },
        { id: 'o2', text: '', imageUrl: 'https://host/b.jpg' },
        { id: 'o3', text: 'Skill India' },
      ])
    })

    it('should send the question image in questionImageUrl, only when there is one', () => {
      const withImage = toApiQuestion({ ...poll, text: 'Which initiative?<img src="https://host/q.jpg" alt="">' })
      expect(withImage.text).toBe('Which initiative?')
      expect(withImage.questionImageUrl).toBe('https://host/q.jpg')
      expect(toApiQuestion({ type: 'TEXT', text: 'Why?', questionImageUrl: 'https://host/q2.jpg' }))
        .toEqual({ type: 'TEXT', text: 'Why?', maxChars: 180, questionImageUrl: 'https://host/q2.jpg' })
      expect('questionImageUrl' in toApiQuestion({ ...poll, text: 'Plain' })).toBe(false)
    })
  })
})
