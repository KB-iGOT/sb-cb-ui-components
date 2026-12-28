import { HttpClient, HttpErrorResponse } from '@angular/common/http'
import { Inject, Injectable, Optional } from '@angular/core'
import { Observable } from 'rxjs'
import { catchError, map } from 'rxjs/operators'
import {
  LI_DEFAULT_API_BASE,
  LI_MAX_WORDS,
  LI_MIN_WORDS,
  liMaxCharsLimit,
  LI_DEFAULT_PAGE_SIZE,
  LI_ERROR_GROUP_DELETED,
  LI_ERROR_GROUP_LOCKED,
  LIVE_INTERACTION_CONFIG,
  LiveInteractionConfig,
} from '../constants/live-interaction.constants'
import { LiQuestion } from '../../live-interaction-play/models/li-question.model'
import {
  LiCopyRequest,
  LiCopyResult,
  LiCreateResult,
  LiQuestionGroup,
  LiQuestionGroupUpdate,
  LiReadExtras,
  LiReadResult,
  LiSearchRequest,
  LiSearchResult,
  LiUpdateResult,
  RtsResponse,
} from '../models/live-interaction.model'

/** What every Live Interaction call fails with, so callers need not read the RTS envelope themselves */
export class LiveInteractionApiError extends Error {
  constructor(
    /** params.err, else responseCode, else 'UNKNOWN' */
    readonly code: string,
    /** HTTP status; 0 for a network failure, 200 for a failure reported inside a 200 */
    readonly status: number,
    readonly original?: any,
  ) {
    super(`Live Interaction request failed: ${code}`)
    this.name = 'LiveInteractionApiError'
  }

  /** the server's own reason (params.errmsg), or '' */
  get serverMessage(): string {
    const original = this.original || {}
    const body = original.error && typeof original.error === 'object' ? original.error : original
    const message = body && body.params && body.params.errmsg
    return typeof message === 'string' ? message.trim() : ''
  }

  /** The group already has what locks it, so it cannot be edited; use it as a template instead */
  get isGroupLocked(): boolean {
    return this.code === LI_ERROR_GROUP_LOCKED
  }

  /** The group is not there any more (404, or 409 RTS_GROUP_DELETED) */
  get isGroupGone(): boolean {
    return this.status === 404 || this.code === LI_ERROR_GROUP_DELETED
  }
}

/**
 * The RTS API names a form's id rtsQuestionGroupId (and a copy's source sourceRtsQuestionGroupId); responses from
 * before the rename say groupId / sourceGroupId. The library's model keeps groupId, so every response is mapped here.
 */
export function withGroupId<T extends { groupId?: string }>(result: T): T {
  if (!result) {
    return result
  }
  const raw = result as any
  const mapped: any = { ...raw, groupId: raw.rtsQuestionGroupId || raw.groupId }
  if (raw.sourceRtsQuestionGroupId || raw.sourceGroupId) {
    mapped.sourceGroupId = raw.sourceRtsQuestionGroupId || raw.sourceGroupId
  }
  return mapped
}

/**
 * Only the fields the API takes for the question's type. The builder keeps the values of a type the
 * user switched away from, so without this a TEXT question could go out with options, or a POLL
 * with correct answers. Question and option texts are the editors' rich text (HTML, images included) and go as they
 * are; questionImageUrl and an option's imageUrl go only when the form already has them (from the API).
 */
export function toApiQuestion(question: LiQuestion, sendMaxWords = false): LiQuestion {
  const questionImageUrl = question.questionImageUrl
  const withImage = (apiQuestion: LiQuestion): LiQuestion =>
    questionImageUrl ? { ...apiQuestion, questionImageUrl } : apiQuestion
  if (question.type === 'SINGLE' || question.type === 'MULTI') {
    const mode = question.mode || 'GRADED'
    const options = (question.options || []).map(option => option.imageUrl
      ? { id: option.id, text: option.text, imageUrl: option.imageUrl }
      : { id: option.id, text: option.text })
    const apiQuestion: LiQuestion = { mode, options, type: question.type, text: question.text }
    if (mode === 'GRADED') {
      // a correct answer pointing at a deleted option would be refused, or worse, kept
      const optionIds = new Set(options.map(option => option.id))
      apiQuestion.correctOptionIds = (question.correctOptionIds || []).filter(id => optionIds.has(id))
    }
    return withImage(apiQuestion)
  }
  // MAX Character within the API's limit for the type (Open Ended 300, Word Cloud 20 per word)
  const limit = liMaxCharsLimit(question.type)
  const apiQuestion: LiQuestion = {
    type: question.type,
    text: question.text,
    maxChars: limit ? Math.min(question.maxChars || limit, limit) : question.maxChars || undefined,
  }
  if (sendMaxWords && question.type === 'WORD_CLOUD') {
    const words = Number(question.maxWords) || LI_MAX_WORDS
    apiQuestion.maxWords = Math.min(Math.max(Math.round(words), LI_MIN_WORDS), LI_MAX_WORDS)
  }
  return withImage(apiQuestion)
}

/**
 * Create, update and search for Live Interaction forms (RTS question groups).
 * Calls go through the host's HttpClient so its interceptors add the user's auth, as for the
 * library's other portal APIs. The read API is not here yet: its contract has not been shared.
 */
@Injectable({
  providedIn: 'root',
})
export class LiveInteractionService {
  private readonly apiBase: string
  /** LiveInteractionConfig.maxWords: Word Cloud questions carry maxWords */
  readonly sendMaxWords: boolean

  constructor(
    private http: HttpClient,
    @Optional() @Inject(LIVE_INTERACTION_CONFIG) config?: LiveInteractionConfig,
  ) {
    this.apiBase = ((config && config.apiBase) || LI_DEFAULT_API_BASE).replace(/\/+$/, '')
    this.sendMaxWords = !!(config && config.maxWords)
  }

  /**
   * Saves a new form with all its questions in one call (POST /rts/v1/question-group). batchId goes only from the
   * Program Coordinator flow; the creator's form belongs to the program's session. The result has the new groupId
   * and the questions as saved, each with its questionId.
   */
  createGroup(group: LiQuestionGroup): Observable<LiCreateResult> {
    const request: any = {
      programId: group.programId,
      sessionId: group.sessionId,
      title: group.title,
      description: group.description || '',
      questions: group.questions.map(question => toApiQuestion(question, this.sendMaxWords)),
    }
    if (group.batchId) {
      request.batchId = group.batchId
    }
    return this.unwrap(this.http.post<RtsResponse<LiCreateResult>>(`${this.apiBase}/question-group`, { request }))
      .pipe(map(result => ({
        ...withGroupId(result),
        questions: result && Array.isArray(result.questions) ? result.questions : [],
      })))
  }

  /**
   * Copies a form, with its questions, into a session as a new form (POST /rts/v1/question-group/copy). The source is
   * not changed and may be locked. The result is the new form, as create returns it, with sourceGroupId.
   * Fails e.g. with 404 (source not found), 409 RTS_GROUP_DELETED, 409 RTS_RESOURCE_LIMIT_REACHED, or 403 for a batch.
   */
  copyGroup(copy: LiCopyRequest): Observable<LiCopyResult> {
    const request: any = {
      programId: copy.programId,
      sessionId: copy.sessionId,
      rtsQuestionGroupId: copy.groupId,
      target: {
        programId: copy.target.programId,
        sessionId: copy.target.sessionId,
        batchId: copy.target.batchId || null,
      },
    }
    if (copy.title) {
      request.title = copy.title
    }
    return this.unwrap(this.http.post<RtsResponse<LiCopyResult>>(`${this.apiBase}/question-group/copy`, { request }))
      .pipe(map(result => withGroupId(result)))
  }

  /**
   * One form with its questions: POST /rts/v1/question-group/read with
   * { request: { programId, sessionId, rtsQuestionGroupId } } (backend: only a Content Creator of the program may read
   * it; 403 otherwise, 404 when it does not exist, 409 RTS_GROUP_DELETED when deleted). sessionId narrows it to the
   * session's form; it is left out when not given. extras: batchId (the batch the form is read for; the backend finds
   * a form linked from another session through the batch), sent only when set. No source ids are sent.
   */
  readGroup(programId: string, groupId: string, sessionId?: string | null,
            extras: LiReadExtras = {}): Observable<LiReadResult> {
    const request: any = { programId, rtsQuestionGroupId: groupId }
    if (sessionId) {
      request.sessionId = sessionId
    }
    const { batchId } = extras || {} as LiReadExtras
    if (batchId) {
      request.batchId = batchId
    }
    return this.unwrap(this.http.post<RtsResponse<LiReadResult>>(`${this.apiBase}/question-group/read`, { request }))
      .pipe(map(result => ({
        ...withGroupId(result),
        questionCount: result && typeof result.questionCount === 'number' ? result.questionCount
          : (result && Array.isArray(result.questions) ? result.questions.length : 0),
        questions: result && Array.isArray(result.questions) ? result.questions : [],
      })))
  }

  /**
   * Saves a form's title, description and questions (PUT …/question-group/{groupId}, sessionId in the body).
   * The questions sent replace the whole list.
   * Fails with a LiveInteractionApiError whose isGroupLocked is true once the group is locked.
   */
  updateGroup(programId: string, groupId: string, update: LiQuestionGroupUpdate): Observable<LiUpdateResult> {
    const url = `${this.apiBase}/program/${encodeURIComponent(programId)}/question-group/${encodeURIComponent(groupId)}`
    const request: any = {
      title: update.title,
      description: update.description || '',
      updatedOn: update.updatedOn || '',
      questions: update.questions.map(question => toApiQuestion(question, this.sendMaxWords)),
    }
    // the backend checks the form belongs to the session ({ request: { sessionId, … } })
    if (update.sessionId) {
      request.sessionId = update.sessionId
    }
    return this.unwrap(this.http.put<RtsResponse<LiUpdateResult>>(url, { request }))
  }

  /**
   * Deletes a form (DELETE /rts/v1/program/{programId}/question-group/{groupId}?sessionId=). Fails with a
   * LiveInteractionApiError, e.g. 404 when it does not exist or 409 RTS_GROUP_DELETED when already deleted.
   */
  deleteGroup(programId: string, groupId: string, sessionId?: string | null): Observable<void> {
    const base = `${this.apiBase}/program/${encodeURIComponent(programId)}/question-group/${encodeURIComponent(groupId)}`
    const url = sessionId ? `${base}?sessionId=${encodeURIComponent(sessionId)}` : base
    return this.unwrap(this.http.delete<RtsResponse<any>>(url)).pipe(map(() => undefined))
  }

  /**
   * A page of forms for the Use Existing picker (POST …/question-group/search with
   * { request: { filters: {}, page, limit } }): no organisation or created-by filter.
   */
  searchGroups(search: LiSearchRequest = {}): Observable<LiSearchResult> {
    const request = {
      filters: {},
      page: search.page || 0,
      limit: search.limit || LI_DEFAULT_PAGE_SIZE,
    }
    return this.unwrap(this.http.post<RtsResponse<LiSearchResult>>(`${this.apiBase}/question-group/search`, { request }))
      .pipe(map(result => ({
        totalCount: (result && result.totalCount) || 0,
        items: (result && Array.isArray(result.items)) ? result.items.map(item => withGroupId(item)) : [],
      })))
  }

  /** The result of a successful call; any failure, in a 2xx body or as an HTTP error, as a LiveInteractionApiError */
  private unwrap<T>(call: Observable<RtsResponse<T>>): Observable<T> {
    return call.pipe(
      catchError((error: HttpErrorResponse) => {
        throw new LiveInteractionApiError(errorCode(error && error.error), (error && error.status) || 0, error)
      }),
      map((response: RtsResponse<T>) => {
        if (!response || response.responseCode !== 'OK' || (response.params && response.params.status === 'FAILED')) {
          throw new LiveInteractionApiError(errorCode(response), 200, response)
        }
        return response.result
      }),
    )
  }
}

function errorCode(body: any): string {
  return (body && body.params && body.params.err) || (body && body.responseCode) || 'UNKNOWN'
}
