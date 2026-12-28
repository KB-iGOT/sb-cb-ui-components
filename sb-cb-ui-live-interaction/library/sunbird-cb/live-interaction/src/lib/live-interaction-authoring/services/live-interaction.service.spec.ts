import { TestBed } from '@angular/core/testing'
import { HTTP_INTERCEPTORS, HttpHandler, HttpInterceptor, HttpRequest, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { LIVE_INTERACTION_CONFIG } from '../constants/live-interaction.constants'
import { LiQuestion } from '../../live-interaction-play/models/li-question.model'
import { LiQuestionGroup } from '../models/live-interaction.model'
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

    it('should put the session, title, description, updatedOn and the whole question list', () => {
      let result: any
      service.updateGroup('do_P1', 'do_A', {
        sessionId: 'do_S1',
        title: 'Design Understanding v2',
        description: 'Session check-in',
        updatedOn: '2026-11-26T10:00:00Z',
        questions: [gradedSingle, gradedMulti],
      }).subscribe(r => result = r)

      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/program/do_P1/question-group/do_A')
      expect(req.request.method).toBe('PUT')
      expect(req.request.body).toEqual({
        request: {
          sessionId: 'do_S1',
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

  describe('deleteGroup', () => {
    beforeEach(() => setUp())

    it('should delete the form for the session', () => {
      let done = false
      service.deleteGroup('do_P1', 'do_A', 'do_S1').subscribe(() => done = true)

      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/program/do_P1/question-group/do_A?sessionId=do_S1')
      expect(req.request.method).toBe('DELETE')
      req.flush(envelope('api.rts.group.delete', {}))
      expect(done).toBe(true)
    })

    it('should leave out the session when not given', () => {
      service.deleteGroup('do_P1', 'do_A').subscribe()
      httpMock.expectOne('apis/proxies/v8/rts/v1/program/do_P1/question-group/do_A').flush(envelope('api.rts.group.delete', {}))
    })

    it('should tell a form that is already gone from other failures', () => {
      const errors: LiveInteractionApiError[] = []
      service.deleteGroup('do_P1', 'gone').subscribe({ error: e => errors.push(e) })
      httpMock.expectOne('apis/proxies/v8/rts/v1/program/do_P1/question-group/gone')
        .flush({ params: { err: 'RTS_GROUP_NOT_FOUND' } }, { status: 404, statusText: 'Not Found' })
      service.deleteGroup('do_P1', 'deleted').subscribe({ error: e => errors.push(e) })
      httpMock.expectOne('apis/proxies/v8/rts/v1/program/do_P1/question-group/deleted')
        .flush({ params: { err: 'RTS_GROUP_DELETED' } }, { status: 409, statusText: 'Conflict' })
      service.deleteGroup('do_P1', 'locked').subscribe({ error: e => errors.push(e) })
      httpMock.expectOne('apis/proxies/v8/rts/v1/program/do_P1/question-group/locked')
        .flush(lockedBody, { status: 409, statusText: 'Conflict' })

      expect(errors.map(e => e.isGroupGone)).toEqual([true, true, false])
    })
  })

  describe('copyGroup', () => {
    beforeEach(() => setUp())
    const source = { programId: 'do_P1', sessionId: 'do_S1', groupId: 'do_A' }

    it('should post the source, the target session and the title, and return the new form', () => {
      let result: any
      service.copyGroup({ ...source, target: { programId: 'do_P2', sessionId: 'do_S2' }, title: 'Quiz (Copy)' })
        .subscribe(r => result = r)

      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/question-group/copy')
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual({ request: {
        programId: 'do_P1', sessionId: 'do_S1', rtsQuestionGroupId: 'do_A',
        target: { programId: 'do_P2', sessionId: 'do_S2', batchId: null }, title: 'Quiz (Copy)',
      } })
      req.flush(envelope('api.rts.group.copy', { groupId: 'do_B', sourceGroupId: 'do_A', programId: 'do_P2', questionCount: 2 }))
      expect(result).toEqual(expect.objectContaining({ groupId: 'do_B', sourceGroupId: 'do_A' }))
    })

    it('should read the new form\'s id and its source from the renamed keys', () => {
      let result: any
      service.copyGroup({ ...source, target: { programId: 'do_P2', sessionId: 'do_S2' } }).subscribe(r => result = r)

      httpMock.expectOne('apis/proxies/v8/rts/v1/question-group/copy')
        .flush(envelope('api.rts.group.copy', { rtsQuestionGroupId: 'do_B', sourceRtsQuestionGroupId: 'do_A' }))
      expect(result).toEqual(expect.objectContaining({ groupId: 'do_B', sourceGroupId: 'do_A' }))
    })

    it('should leave out the title when none is given, so the server names it', () => {
      service.copyGroup({ ...source, target: { programId: 'do_P1', sessionId: 'do_S9', batchId: 'b1' } }).subscribe()
      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/question-group/copy')
      expect(req.request.body.request.title).toBeUndefined()
      expect(req.request.body.request.target.batchId).toBe('b1')
      req.flush(envelope('api.rts.group.copy', { groupId: 'do_B' }))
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

    it('should post the program, session and form id, and return the form with its questions', () => {
      let result: any
      service.readGroup('do_P1', 'do_A', 'S1').subscribe(r => result = r)
      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/question-group/read')
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual({ request: { programId: 'do_P1', sessionId: 'S1', rtsQuestionGroupId: 'do_A' } })
      req.flush(envelope('api.rts.questiongroup.read', read))
      expect(result).toEqual(read)
    })

    it('should leave out the session when not given, and default the questions', () => {
      let result: any
      service.readGroup('do_P1', 'do_A').subscribe(r => result = r)
      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/question-group/read')
      expect(req.request.body).toEqual({ request: { programId: 'do_P1', rtsQuestionGroupId: 'do_A' } })
      req.flush(envelope('api.rts.questiongroup.read', { groupId: 'do_A', programId: 'do_P1', title: 'Empty' }))
      expect(result).toEqual({ groupId: 'do_A', programId: 'do_P1', title: 'Empty', questionCount: 0, questions: [] })
    })

    it('should send the batch when given, and never the source session or program', () => {
      service.readGroup('do_P1', 'do_A', 'S1', { batchId: 'B1', sourceSessionId: 'S0', sourceProgramId: 'do_P0' } as any)
        .subscribe()
      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/question-group/read')
      expect(req.request.body).toEqual({ request: {
        programId: 'do_P1', sessionId: 'S1', rtsQuestionGroupId: 'do_A', batchId: 'B1',
      } })
      req.flush(envelope('api.rts.questiongroup.read', read))
    })

    it('should leave out the batch when it is not set', () => {
      service.readGroup('do_P1', 'do_A', 'S1', { batchId: null }).subscribe()
      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/question-group/read')
      expect(req.request.body).toEqual({ request: { programId: 'do_P1', sessionId: 'S1', rtsQuestionGroupId: 'do_A' } })
      req.flush(envelope('api.rts.questiongroup.read', read))
    })

    it('should fail with the API error (e.g. 403 when not a content creator)', () => {
      let failed: any
      service.readGroup('do_P1', 'do_A').subscribe({ error: error => failed = error })
      httpMock.expectOne('apis/proxies/v8/rts/v1/question-group/read')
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

    it('should post empty filters and the page, and return the page', () => {
      let result: any
      service.searchGroups({ page: 2, limit: 10 }).subscribe(r => result = r)

      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/question-group/search')
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual({ request: { filters: {}, page: 2, limit: 10 } })
      req.flush(envelope('api.rts.questiongroup.search', { totalCount: 231, items: [item] }))

      expect(result).toEqual({ totalCount: 231, items: [item] })
    })

    it('should give each item its groupId from rtsQuestionGroupId', () => {
      let result: any
      service.searchGroups().subscribe(r => result = r)

      const { groupId, ...renamed } = item
      httpMock.expectOne('apis/proxies/v8/rts/v1/question-group/search')
        .flush(envelope('api.rts.questiongroup.search', { totalCount: 1, items: [{ ...renamed, rtsQuestionGroupId: groupId }] }))

      expect(result.items[0].groupId).toBe('do_A')
    })

    it('should ask for the first page of 10, with empty filters, by default', () => {
      service.searchGroups().subscribe()

      const req = httpMock.expectOne('apis/proxies/v8/rts/v1/question-group/search')
      expect(req.request.body).toEqual({ request: { filters: {}, page: 0, limit: 10 } })
      req.flush(envelope('api.rts.questiongroup.search', { totalCount: 0, items: [] }))
    })

    it('should return an empty page when the result has no items', () => {
      let result: any
      service.searchGroups().subscribe(r => result = r)

      httpMock.expectOne('apis/proxies/v8/rts/v1/question-group/search').flush(envelope('api.rts.questiongroup.search', {}))

      expect(result).toEqual({ totalCount: 0, items: [] })
    })
  })

  describe('failures', () => {
    beforeEach(() => setUp())

    it('should fail when a 200 carries a failed status', () => {
      let error: any
      service.searchGroups().subscribe({ error: e => error = e })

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

      service.searchGroups().subscribe()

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

    it('should default max characters to the type\'s limit, and keep them within it', () => {
      expect(toApiQuestion({ type: 'WORD_CLOUD', text: 'Words' }).maxChars).toBe(20)
      expect(toApiQuestion({ type: 'TEXT', text: 'Why?' }).maxChars).toBe(300)
      expect(toApiQuestion({ type: 'TEXT', text: 'Why?', maxChars: 180 }).maxChars).toBe(180)
      expect(toApiQuestion({ type: 'TEXT', text: 'Why?', maxChars: 300 }).maxChars).toBe(300)
      expect(toApiQuestion({ type: 'TEXT', text: 'Why?', maxChars: 301 }).maxChars).toBe(300)
      expect(toApiQuestion({ type: 'WORD_CLOUD', text: 'Words', maxChars: 12 }).maxChars).toBe(12)
    })

    it('should send maxWords only when asked to (the API refuses fields it does not know), always 1', () => {
      expect('maxWords' in toApiQuestion({ type: 'WORD_CLOUD', text: 'Words', maxWords: 2 })).toBe(false)
      expect(toApiQuestion({ type: 'WORD_CLOUD', text: 'Words', maxWords: 2 }, true).maxWords).toBe(1)
      expect(toApiQuestion({ type: 'WORD_CLOUD', text: 'Words', maxWords: 9 }, true).maxWords).toBe(1)
      expect(toApiQuestion({ type: 'WORD_CLOUD', text: 'Words' }, true).maxWords).toBe(1)
      expect('maxWords' in toApiQuestion({ type: 'TEXT', text: 'Why?', maxWords: 2 }, true)).toBe(false)
    })

    it('should send only the id and text of each option', () => {
      const question: any = { ...poll, options: [{ id: 'o1', text: 'A', isCorrect: true }, { id: 'o2', text: 'B' }] }
      expect(toApiQuestion(question).options).toEqual([{ id: 'o1', text: 'A' }, { id: 'o2', text: 'B' }])
    })

    it('should send the rich text of the question and its options as it is, images included', () => {
      const html = '<p>Which <b>initiative</b>?</p><img src="https://host/q.jpg" alt="">'
      const question: any = { ...poll, text: html, options: [
        { id: 'o1', text: '<p><i>Mission</i> Karmayogi</p>' },
        { id: 'o2', text: 'Skill India<img src="https://host/b.jpg" alt="">' },
      ] }
      const sent = toApiQuestion(question)
      expect(sent.text).toBe(html)
      expect(sent.options).toEqual([
        { id: 'o1', text: '<p><i>Mission</i> Karmayogi</p>' },
        { id: 'o2', text: 'Skill India<img src="https://host/b.jpg" alt="">' },
      ])
      expect('questionImageUrl' in sent).toBe(false)
    })

    it('should pass on questionImageUrl and an option imageUrl the form already has', () => {
      expect(toApiQuestion({ type: 'TEXT', text: 'Why?', questionImageUrl: 'https://host/q2.jpg' }))
        .toEqual({ type: 'TEXT', text: 'Why?', maxChars: 300, questionImageUrl: 'https://host/q2.jpg' })
      const question: any = {
        ...poll,
        options: [{ id: 'o1', text: 'A', imageUrl: 'https://host/a.jpg' }, { id: 'o2', text: 'B', imageUrl: null }],
      }
      expect(toApiQuestion(question).options)
        .toEqual([{ id: 'o1', text: 'A', imageUrl: 'https://host/a.jpg' }, { id: 'o2', text: 'B' }])
    })
  })
})
