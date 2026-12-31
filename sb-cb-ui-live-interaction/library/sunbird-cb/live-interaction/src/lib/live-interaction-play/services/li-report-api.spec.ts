import {
  LI_REPORT_DOWNLOAD_TYPES,
  liReportDownloadBody,
  liReportErrorCode,
  liReportErrorMessage,
  liReportErrorWithBody,
  liReportFileName,
  liReportFromSummary,
  liReportRefusal,
  liReportRespondentsBody,
  liReportSummaryBody,
  liRespondentsFrom,
  liSaveBlob,
} from './li-report-api'

describe('Reports API helpers (RTS – Reports API Contract)', () => {
  const ctx = { programId: 'do_p', batchId: 'b1', sessionId: 's1', groupId: 'g1' }
  const run = { programId: 'do_p', batchId: 'b1', sessionId: 's1', rtsQuestionGroupId: 'g1' }

  describe('the bodies (parsed strictly: only the contract\'s fields)', () => {
    it('summary: the run\'s ids', () => {
      expect(liReportSummaryBody(ctx)).toEqual({ request: run })
    })

    it('respondents: the question\'s id and at most one filter, the option winning', () => {
      expect(liReportRespondentsBody(ctx, 'uuid-1')).toEqual({ request: { ...run, questionId: 'uuid-1' } })
      expect(liReportRespondentsBody(ctx, 'uuid-1', { optionId: 'o1' })).toEqual({ request: { ...run, questionId: 'uuid-1', optionId: 'o1' } })
      expect(liReportRespondentsBody(ctx, 'uuid-1', { word: 'calm' })).toEqual({ request: { ...run, questionId: 'uuid-1', word: 'calm' } })
      expect(liReportRespondentsBody(ctx, 'uuid-1', { optionId: 'o1', word: 'calm' }).request).not.toHaveProperty('word')
      expect(liReportRespondentsBody(ctx, 'uuid-1', { optionId: '', word: '' }).request).toEqual({ ...run, questionId: 'uuid-1' })
    })

    it('download: the report type, respondents first in the menu', () => {
      expect(LI_REPORT_DOWNLOAD_TYPES).toEqual(['RESPONDENTS', 'QUESTION_RESULTS'])
      expect(liReportDownloadBody(ctx, 'QUESTION_RESULTS')).toEqual({ request: { ...run, reportType: 'QUESTION_RESULTS' } })
    })
  })

  describe('the summary', () => {
    const body = {
      id: 'api.rts.report.summary', params: { status: 'SUCCESSFUL' }, responseCode: 'OK',
      result: {
        title: 'Warm up', launchedOn: '2026-12-10T05:00:00Z', endedOn: '2026-12-10T05:20:00Z', responderCount: 4,
        questions: [
          {
            questionNo: 1, questionId: 'uuid-1', type: 'SINGLE', responseCount: 4, correctCount: 3,
            options: [{ id: 'o1', text: 'Green', count: 1 }, { id: 'o2', text: 'Blue', count: 3 }],
          },
          { questionNo: 2, questionId: 'uuid-2', type: 'WORD_CLOUD', responseCount: 2, words: [{ word: 'calm', count: 2 }, { word: '' }] },
          {
            questionNo: 3, questionId: 'uuid-3', type: 'TEXT', responseCount: 1,
            textAnswers: [{ userId: 'u1', name: 'Asha', text: 'Because', answeredOn: '2026-12-10T05:10:00Z' }, { text: 7 }],
          },
          { questionNo: 0, questionId: 'bad' },
          { questionNo: 1.5, questionId: 'bad' },
        ],
      },
    }

    it('reads the run and one card per question, questionNo as the 0-based index', () => {
      const report = liReportFromSummary(body)
      expect(report).toEqual(expect.objectContaining({
        title: 'Warm up', launchedAt: '2026-12-10T05:00:00Z', endedAt: '2026-12-10T05:20:00Z', responderCount: 4,
      }))
      expect(report.questions).toEqual([
        { questionIndex: 0, questionId: 'uuid-1', total: 4, correctCount: 3, counts: { o1: 1, o2: 3 } },
        { questionIndex: 1, questionId: 'uuid-2', total: 2, words: [['calm', 2]] },
        {
          questionIndex: 2, questionId: 'uuid-3', total: 1,
          textAnswers: [{ text: 'Because', userId: 'u1', name: 'Asha', answeredAt: '2026-12-10T05:10:00Z' }],
        },
      ])
    })

    it('takes the bare result too, and copes with nothing', () => {
      expect(liReportFromSummary(body.result).questions.length).toBe(3)
      expect(liReportFromSummary(null)).toEqual({ questions: [] })
      expect(liReportFromSummary({ result: { questions: 'x' } })).toEqual({ questions: [] })
    })

    it('counts are never negative or not numbers', () => {
      const report = liReportFromSummary({ questions: [{ questionNo: 1, responseCount: -2, options: [{ id: 'o1', count: 'many' }] }] })
      expect(report.questions[0]).toEqual({ questionIndex: 0, total: 0, counts: { o1: 0 } })
    })
  })

  it('the respondents as person rows, skipping rows with no user', () => {
    expect(liRespondentsFrom({ result: { respondents: [{ userId: 'u1', name: 'Asha' }, { name: 'nobody' }, { userId: 7 }] } })).toEqual([
      { userId: 'u1', name: 'Asha', connected: true },
      { userId: '7', name: '', connected: true },
    ])
    expect(liRespondentsFrom({})).toEqual([])
  })

  it('a word cloud: each respondent keeps the words they sent', () => {
    expect(liRespondentsFrom({ result: { type: 'WORD_CLOUD', respondents: [
      { userId: 'u1', name: 'Asha', answeredOn: '2026-12-29T10:00:00Z', words: ['good'] },
      { userId: 'u2', name: 'Ravi', words: [' ', 'calm', 'clear'] },
    ] } })).toEqual([
      { userId: 'u1', name: 'Asha', connected: true, words: ['good'] },
      { userId: 'u2', name: 'Ravi', connected: true, words: ['calm', 'clear'] },
    ])
  })

  it('a graded multiple choice: everyone in responderGroups, with their choice and verdict', () => {
    const body = { result: { type: 'MULTI', mode: 'GRADED', optionId: 'o1', responderGroups: [
      { outcome: 'CORRECT', count: 0, respondents: [] },
      { outcome: 'INCORRECT', count: 2, respondents: [
        { userId: 'u1', name: 'Chang', choice: [{ id: 'o1', text: '<p>A</p>' }, { id: 'o2' }, { id: 'o4' }], isCorrect: false,
          choiceLabels: ['A', 'B', 'D'] },
        { userId: 'u2', name: 'Asha', choice: ['o1'] },
        { name: 'nobody' },
      ] },
    ] } }
    expect(liRespondentsFrom(body)).toEqual([
      { userId: 'u1', name: 'Chang', connected: true, choice: ['o1', 'o2', 'o4'], isCorrect: false },
      { userId: 'u2', name: 'Asha', connected: true, choice: ['o1'], isCorrect: false },
    ])
  })

  it('option groups: a person in two groups is listed once with both option ids', () => {
    const body = { responderGroups: [
      { optionId: 'o1', respondents: [{ userId: 'u1', name: 'Asha' }] },
      { optionId: 'o2', respondents: [{ userId: 'u1', name: 'Asha' }, { userId: 'u2', name: 'Ravi' }] },
      null,
    ] }
    expect(liRespondentsFrom(body)).toEqual([
      { userId: 'u1', name: 'Asha', connected: true, choice: ['o1', 'o2'] },
      { userId: 'u2', name: 'Ravi', connected: true, choice: ['o2'] },
    ])
  })

  describe('the file name', () => {
    it('from Content-Disposition, plain or RFC 5987', () => {
      expect(liReportFileName('attachment; filename="rts_b1_g1_respondents.csv"', ctx, 'RESPONDENTS')).toBe('rts_b1_g1_respondents.csv')
      expect(liReportFileName('attachment; filename=report.csv', ctx, 'RESPONDENTS')).toBe('report.csv')
      expect(liReportFileName('attachment; filename="a.csv"; filename*=UTF-8\'\'r%C3%A9sum%C3%A9.csv', ctx, 'RESPONDENTS'))
        .toBe('r_sum_.csv')
    })

    it('the contract\'s name when the header is missing or unreadable, made safe', () => {
      expect(liReportFileName(null, ctx, 'RESPONDENTS')).toBe('rts_b1_g1_respondents.csv')
      expect(liReportFileName('', ctx, 'QUESTION_RESULTS')).toBe('rts_b1_g1_question_results.csv')
      expect(liReportFileName(null, { ...ctx, batchId: 'b/1' }, 'RESPONDENTS')).toBe('rts_b_1_g1_respondents.csv')
      expect(liReportFileName('attachment; filename="../../x.csv"', ctx, 'RESPONDENTS')).toBe('.._.._x.csv')
    })
  })

  describe('the refusals', () => {
    const notEnded = { status: 409, error: { params: { err: 'RTS_SESSION_NOT_ENDED', errmsg: 'Session has not ended' } } }

    it('reads the code and message from params', () => {
      expect(liReportErrorCode(notEnded)).toBe('RTS_SESSION_NOT_ENDED')
      expect(liReportErrorMessage(notEnded)).toBe('Session has not ended')
      expect(liReportErrorCode({ status: 500 })).toBe('')
      expect(liReportErrorMessage(null)).toBe('')
    })

    it('not ended (409) and too many (429); anything else is the screen\'s plain failure', () => {
      expect(liReportRefusal(notEnded)).toBe('NOT_ENDED')
      expect(liReportRefusal({ status: 409 })).toBe('NOT_ENDED')
      expect(liReportRefusal({ status: 409, error: { params: { err: 'RTS_OTHER' } } })).toBeNull()
      expect(liReportRefusal({ status: 429 })).toBe('TOO_MANY')
      expect(liReportRefusal({ status: 400, error: { params: { err: 'RTS_TOO_MANY_REQUESTS' } } })).toBe('TOO_MANY')
      expect(liReportRefusal({ status: 500 })).toBeNull()
      expect(liReportRefusal(null)).toBeNull()
    })

    it('reads a Blob refusal\'s JSON back, and leaves anything else as it was', async () => {
      const blob = new Blob([JSON.stringify(notEnded.error)], { type: 'application/json' })
      const parsed = await liReportErrorWithBody({ status: 409, error: blob })
      expect(parsed.status).toBe(409)
      expect(liReportRefusal(parsed)).toBe('NOT_ENDED')
      const notJson = { status: 500, error: new Blob(['<html>'], { type: 'text/html' }) }
      expect(await liReportErrorWithBody(notJson)).toBe(notJson)
      expect(await liReportErrorWithBody(notEnded)).toBe(notEnded)
      expect(await liReportErrorWithBody(null)).toBeNull()
    })
  })

  it('saves a Blob through a temporary link, then lets the URL go', () => {
    jest.useFakeTimers()
    const original = { create: (URL as any).createObjectURL, revoke: (URL as any).revokeObjectURL }
    const created = jest.fn(() => 'blob:x')
    const revoked = jest.fn()
    ;(URL as any).createObjectURL = created
    ;(URL as any).revokeObjectURL = revoked
    let clicked = null as HTMLAnchorElement | null
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked = this
      expect(document.body.contains(this)).toBe(true)
    })
    const blob = new Blob(['a,b'])
    liSaveBlob(blob, 'r.csv')
    expect(created).toHaveBeenCalledWith(blob)
    expect(clicked!.download).toBe('r.csv')
    expect(clicked!.href).toBe('blob:x')
    expect(document.body.contains(clicked)).toBe(false)
    expect(revoked).not.toHaveBeenCalled()
    jest.runAllTimers()
    expect(revoked).toHaveBeenCalledWith('blob:x')
    click.mockRestore()
    ;(URL as any).createObjectURL = original.create
    ;(URL as any).revokeObjectURL = original.revoke
    jest.useRealTimers()
  })
})
