// The Reports APIs of an ended run (cb-ext-rts-service "RTS – Reports API Contract"), as plain helpers a portal host
// uses with its own HttpClient: the paths, the bodies, reading the results and the refusals, and saving the CSV.
import { LiContext, LiPerson, LiReport, LiReportQuestion, LiTextAnswer } from '../models/li-play.model'

/** The Reports tab: the run and one card per question (JSON), under the portal's RTS proxy base, e.g. /apis/proxies/v8 */
export const LI_REPORT_SUMMARY_BODY_PATH = '/rts/v1/live-interaction/report/summary'
/** Who responded to one question, option or word (JSON) */
export const LI_REPORT_RESPONDENTS_BODY_PATH = '/rts/v1/live-interaction/report/respondents'
/** One CSV file: the respondents or the question results (text/csv, attachment) */
export const LI_REPORT_DOWNLOAD_BODY_PATH = '/rts/v1/live-interaction/report'

/** the two CSV reports: one row per learner per question, or one row per option / word */
export type LiReportDownloadType = 'RESPONDENTS' | 'QUESTION_RESULTS'

/** the download menu's options, in the order it lists them */
export const LI_REPORT_DOWNLOAD_TYPES: LiReportDownloadType[] = ['RESPONDENTS', 'QUESTION_RESULTS']

/** The run's ids, as every Reports API takes them (the body is parsed strictly: nothing else may be sent) */
export interface LiReportRunIds {
  programId: string
  batchId: string
  sessionId: string
  rtsQuestionGroupId: string
}

/** narrows Who responded: an option of a choice question, or a word of a word cloud (never both) */
export interface LiRespondentsFilter {
  optionId?: string
  word?: string
}

function runIds(ctx: LiContext): LiReportRunIds {
  return { programId: ctx.programId, batchId: ctx.batchId, sessionId: ctx.sessionId, rtsQuestionGroupId: ctx.groupId }
}

/** POST LI_REPORT_SUMMARY_BODY_PATH's body: the run's ids */
export function liReportSummaryBody(ctx: LiContext): { request: LiReportRunIds } {
  return { request: runIds(ctx) }
}

/**
 * POST LI_REPORT_RESPONDENTS_BODY_PATH's body: the run's ids, the question's id (the summary's UUID, not 'Q<n>') and
 * at most one filter. An optionId wins over a word, since the API refuses both.
 */
export function liReportRespondentsBody(ctx: LiContext, questionId: string, filter?: LiRespondentsFilter | null): {
  request: LiReportRunIds & { questionId: string, optionId?: string, word?: string },
} {
  const request: LiReportRunIds & { questionId: string, optionId?: string, word?: string } = { ...runIds(ctx), questionId }
  if (filter && filter.optionId) {
    request.optionId = filter.optionId
  } else if (filter && filter.word) {
    request.word = filter.word
  }
  return { request }
}

/** POST LI_REPORT_DOWNLOAD_BODY_PATH's body: the run's ids and which file */
export function liReportDownloadBody(ctx: LiContext, type: LiReportDownloadType): {
  request: LiReportRunIds & { reportType: LiReportDownloadType },
} {
  return { request: { ...runIds(ctx), reportType: type } }
}

function resultOf(body: any): any {
  return body && body.result && typeof body.result === 'object' ? body.result : body || {}
}

function count(value: any): number {
  return typeof value === 'number' && isFinite(value) && value > 0 ? value : 0
}

function reportQuestionFrom(card: any): LiReportQuestion | null {
  const questionNo = card && Number(card.questionNo)
  if (!questionNo || questionNo < 1 || Math.floor(questionNo) !== questionNo) {
    return null
  }
  const question: LiReportQuestion = { questionIndex: questionNo - 1, total: count(card.responseCount) }
  if (typeof card.questionId === 'string' && card.questionId) {
    question.questionId = card.questionId
  }
  if (typeof card.correctCount === 'number') {
    question.correctCount = count(card.correctCount)
  }
  if (Array.isArray(card.options)) {
    const counts: Record<string, number> = {}
    card.options.forEach((option: any) => {
      if (option && option.id !== undefined && option.id !== null) {
        counts[String(option.id)] = count(option.count)
      }
    })
    question.counts = counts
  }
  if (Array.isArray(card.words)) {
    question.words = card.words
      .filter((word: any) => word && typeof word.word === 'string' && word.word)
      .map((word: any) => [word.word, count(word.count)] as [string, number])
  }
  if (Array.isArray(card.textAnswers)) {
    question.textAnswers = card.textAnswers
      .filter((answer: any) => answer && typeof answer.text === 'string')
      .map((answer: any) => {
        const text: LiTextAnswer = { text: answer.text }
        if (answer.userId) {
          text.userId = String(answer.userId)
        }
        if (answer.name) {
          text.name = String(answer.name)
        }
        if (answer.answeredOn) {
          text.answeredAt = answer.answeredOn
        }
        return text
      })
  }
  return question
}

/**
 * The summary's result (the platform envelope, or its result) as the Reports tab's report: questionNo (1-based)
 * becomes questionIndex, responseCount the total, options their counts by option id, words [word, count] pairs.
 */
export function liReportFromSummary(body: any): LiReport {
  const result = resultOf(body)
  const report: LiReport = {
    questions: (Array.isArray(result.questions) ? result.questions : [])
      .map(reportQuestionFrom)
      .filter((question: LiReportQuestion | null): question is LiReportQuestion => !!question),
  }
  if (result.endedOn) {
    report.endedAt = result.endedOn
  }
  if (result.launchedOn) {
    report.launchedAt = result.launchedOn
  }
  if (typeof result.title === 'string' && result.title) {
    report.title = result.title
  }
  if (typeof result.responderCount === 'number') {
    report.responderCount = count(result.responderCount)
  }
  return report
}

/** a respondent's chosen option ids: `choice` as [{ id, text }] or ids, else `choiceIds` / `optionIds` */
function respondentChoice(row: any): string[] {
  const list = Array.isArray(row.choice) ? row.choice : Array.isArray(row.choiceIds) ? row.choiceIds
    : Array.isArray(row.optionIds) ? row.optionIds : []
  return list
    .map((item: any) => item && typeof item === 'object' ? item.id : item)
    .filter((id: any) => typeof id === 'string' && id !== '')
}

/** one respondent row as a person: name, chosen option ids, verdict (isCorrect, else the group's outcome), words */
function respondentPerson(row: any, outcome?: unknown): LiPerson {
  const person: LiPerson = { userId: String(row.userId), name: typeof row.name === 'string' ? row.name : '', connected: true }
  const choice = respondentChoice(row)
  if (choice.length) {
    person.choice = choice
  }
  const verdict = typeof row.isCorrect === 'boolean' ? row.isCorrect
    : outcome === 'CORRECT' ? true : outcome === 'INCORRECT' ? false : null
  if (verdict !== null) {
    person.isCorrect = verdict
  }
  const words = Array.isArray(row.words) ? row.words : Array.isArray(row.answer) ? row.answer : []
  const texts = words.filter((word: any) => typeof word === 'string' && word.trim() !== '')
  if (texts.length) {
    person.words = texts
  }
  return person
}

/**
 * The respondents' result (the platform envelope, or its result) as person rows, oldest answer first. A graded
 * multiple choice answers with `responderGroups` (one CORRECT and one INCORRECT group, each respondent with `choice`
 * and `isCorrect`); a group may instead name its optionId. Everyone in the groups is listed once: a person in two
 * option groups gets both option ids in choice. Without groups, the flat `respondents` list.
 */
export function liRespondentsFrom(body: any): LiPerson[] {
  const result = resultOf(body)
  if (Array.isArray(result.responderGroups)) {
    const people: LiPerson[] = []
    const byId = new Map<string, LiPerson>()
    result.responderGroups.forEach((group: any) => {
      if (!group || !Array.isArray(group.respondents)) {
        return
      }
      const optionId = typeof group.optionId === 'string' && group.optionId ? group.optionId : null
      group.respondents.filter((row: any) => row && row.userId).forEach((row: any) => {
        const person = respondentPerson(row, group.outcome)
        if (optionId && !person.choice) {
          person.choice = [optionId]
        }
        const seen = byId.get(person.userId)
        if (!seen) {
          byId.set(person.userId, person)
          people.push(person)
          return
        }
        const merged = (seen.choice || []).concat((person.choice || []).filter(id => (seen.choice || []).indexOf(id) < 0))
        if (merged.length) {
          seen.choice = merged
        }
      })
    })
    return people
  }
  return (Array.isArray(result.respondents) ? result.respondents : [])
    .filter((row: any) => row && row.userId)
    .map((row: any) => respondentPerson(row))
}

/**
 * The CSV's file name: Content-Disposition's filename when the response says it (and the browser may read the
 * header), else the contract's `rts_{batchId}_{rtsQuestionGroupId}_respondents.csv` / `…_question_results.csv`, with
 * any character other than A–Z a–z 0–9 _ . - made `_`.
 */
export function liReportFileName(contentDisposition: string | null | undefined, ctx: LiContext,
                                 type: LiReportDownloadType): string {
  const header = contentDisposition || ''
  const star = /filename\*\s*=\s*(?:UTF-8'[^']*')?([^;]+)/i.exec(header)
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header)
  let name = ''
  try {
    name = star ? decodeURIComponent(star[1].trim().replace(/^"|"$/g, '')) : plain ? plain[1].trim() : ''
  } catch {
    name = plain ? plain[1].trim() : ''
  }
  if (!name) {
    name = `rts_${ctx.batchId}_${ctx.groupId}_${type === 'RESPONDENTS' ? 'respondents' : 'question_results'}.csv`
  }
  return name.replace(/[^A-Za-z0-9_.-]/g, '_')
}

/** a Blob's text: Blob.text where the browser has it, else FileReader */
function blobText(blob: Blob): Promise<string> {
  if (typeof (blob as any).text === 'function') {
    return (blob as any).text()
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })
}

/**
 * A refused download (requested as a Blob) with its JSON envelope read back: the same error, its `error` the parsed
 * body when it was JSON, so liReportErrorMessage and liReportRefusal can read it. Never rejects.
 */
export function liReportErrorWithBody(error: any): Promise<any> {
  const body = error && error.error
  if (typeof Blob === 'undefined' || !(body instanceof Blob)) {
    return Promise.resolve(error)
  }
  return blobText(body).then(
    text => {
      try {
        return { ...error, status: error.status, error: JSON.parse(text) }
      } catch {
        return error
      }
    },
    () => error,
  )
}

/** a refused Reports call's code (params.err), or '' */
export function liReportErrorCode(error: any): string {
  const body = error && error.error
  const code = body && body.params && body.params.err
  return typeof code === 'string' ? code : ''
}

/** a refused Reports call's message (params.errmsg), or '' */
export function liReportErrorMessage(error: any): string {
  const body = error && error.error
  const message = body && body.params && body.params.errmsg
  return typeof message === 'string' ? message : ''
}

/** why a Reports call was refused, when the screen says it its own way: not ended yet (409), or too many reads (429) */
export type LiReportRefusal = 'NOT_ENDED' | 'TOO_MANY'

export function liReportRefusal(error: any): LiReportRefusal | null {
  const code = liReportErrorCode(error)
  if (code === 'RTS_SESSION_NOT_ENDED' || (!code && error && error.status === 409)) {
    return 'NOT_ENDED'
  }
  if (code === 'RTS_TOO_MANY_REQUESTS' || (error && error.status === 429)) {
    return 'TOO_MANY'
  }
  return null
}

/** saves a downloaded file: a temporary object URL behind an `<a download>`, clicked, then let go */
export function liSaveBlob(blob: Blob, fileName: string, doc: Document = document): void {
  const url = URL.createObjectURL(blob)
  const link = doc.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  link.style.display = 'none'
  doc.body.appendChild(link)
  try {
    link.click()
  } finally {
    doc.body.removeChild(link)
    // the click starts the download synchronously; revoking on the next tick keeps old Safari happy
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}
