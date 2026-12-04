import { HttpClient, HttpErrorResponse } from '@angular/common/http'
import { Inject, Injectable, Optional } from '@angular/core'
import { Observable } from 'rxjs'
import { catchError, map } from 'rxjs/operators'
import {
  LI_DEFAULT_API_BASE,
  LI_DEFAULT_MAX_CHARS,
  LI_DEFAULT_PAGE_SIZE,
  LI_ERROR_GROUP_LOCKED,
  LIVE_INTERACTION_CONFIG,
  LiveInteractionConfig,
} from '../constants/live-interaction.constants'
import {
  LiCreateResult,
  LiQuestion,
  LiQuestionGroup,
  LiQuestionGroupUpdate,
  LiReadResult,
  LiSearchRequest,
  LiSearchResult,
  LiUpdateResult,
  RtsResponse,
} from '../models/live-interaction.model'
import { splitTextWithImage } from '../li-form-builder/li-form-draft'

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

  /** The group already has what locks it, so it cannot be edited; use it as a template instead */
  get isGroupLocked(): boolean {
    return this.code === LI_ERROR_GROUP_LOCKED
  }
}

/**
 * Only the fields the API takes for the question's type. The builder keeps the values of a type the
 * user switched away from, so without this a TEXT question could go out with options, or a POLL
 * with correct answers. The builder keeps an image inside the text (`<img>`); the API takes plain text
 * with the image in questionImageUrl, or an option's imageUrl, sent only when there is one.
 */
export function toApiQuestion(question: LiQuestion): LiQuestion {
  const questionParts = splitTextWithImage(question.text)
  const questionImageUrl = question.questionImageUrl || questionParts.imageUrl
  const withImage = (apiQuestion: LiQuestion): LiQuestion =>
    questionImageUrl ? { ...apiQuestion, questionImageUrl } : apiQuestion
  if (question.type === 'SINGLE' || question.type === 'MULTI') {
    const mode = question.mode || 'GRADED'
    const options = (question.options || []).map(option => {
      const parts = splitTextWithImage(option.text)
      const imageUrl = option.imageUrl || parts.imageUrl
      return imageUrl ? { imageUrl, id: option.id, text: parts.text } : { id: option.id, text: parts.text }
    })
    const apiQuestion: LiQuestion = { mode, options, type: question.type, text: questionParts.text }
    if (mode === 'GRADED') {
      // a correct answer pointing at a deleted option would be refused, or worse, kept
      const optionIds = new Set(options.map(option => option.id))
      apiQuestion.correctOptionIds = (question.correctOptionIds || []).filter(id => optionIds.has(id))
    }
    return withImage(apiQuestion)
  }
  return withImage({
    type: question.type,
    text: questionParts.text,
    maxChars: question.maxChars || LI_DEFAULT_MAX_CHARS,
  })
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

  constructor(
    private http: HttpClient,
    @Optional() @Inject(LIVE_INTERACTION_CONFIG) config?: LiveInteractionConfig,
  ) {
    this.apiBase = ((config && config.apiBase) || LI_DEFAULT_API_BASE).replace(/\/+$/, '')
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
      questions: group.questions.map(toApiQuestion),
    }
    if (group.batchId) {
      request.batchId = group.batchId
    }
    return this.unwrap(this.http.post<RtsResponse<LiCreateResult>>(`${this.apiBase}/question-group`, { request }))
      .pipe(map(result => ({
        ...result,
        questions: result && Array.isArray(result.questions) ? result.questions : [],
      })))
  }

  /**
   * One form with its questions (backend: only a Content Creator of the program may read it; 403 otherwise, 404 when
   * it does not exist, 409 RTS_GROUP_DELETED when deleted). sessionId narrows it to the session's form.
   */
  readGroup(programId: string, groupId: string, sessionId?: string | null): Observable<LiReadResult> {
    const base = `${this.apiBase}/program/${encodeURIComponent(programId)}/question-group/${encodeURIComponent(groupId)}`
    const url = sessionId ? `${base}?sessionId=${encodeURIComponent(sessionId)}` : base
    return this.unwrap(this.http.get<RtsResponse<LiReadResult>>(url)).pipe(map(result => ({
      ...result,
      questionCount: result && typeof result.questionCount === 'number' ? result.questionCount
        : (result && Array.isArray(result.questions) ? result.questions.length : 0),
      questions: result && Array.isArray(result.questions) ? result.questions : [],
    })))
  }

  /**
   * Saves a form's title, description and questions. The questions sent replace the whole list.
   * Fails with a LiveInteractionApiError whose isGroupLocked is true once the group is locked.
   */
  updateGroup(programId: string, groupId: string, update: LiQuestionGroupUpdate): Observable<LiUpdateResult> {
    const url = `${this.apiBase}/program/${encodeURIComponent(programId)}/question-group/${encodeURIComponent(groupId)}`
    const request = {
      title: update.title,
      description: update.description || '',
      updatedOn: update.updatedOn || '',
      questions: update.questions.map(toApiQuestion),
    }
    return this.unwrap(this.http.put<RtsResponse<LiUpdateResult>>(url, { request }))
  }

  /** A page of forms for the Use Existing picker */
  searchGroups(search: LiSearchRequest): Observable<LiSearchResult> {
    const request = {
      filter: search.filter,
      query: search.query || '',
      page: search.page || 0,
      limit: search.limit || LI_DEFAULT_PAGE_SIZE,
    }
    return this.unwrap(this.http.post<RtsResponse<LiSearchResult>>(`${this.apiBase}/question-group/search`, { request }))
      .pipe(map(result => ({
        totalCount: (result && result.totalCount) || 0,
        items: (result && Array.isArray(result.items)) ? result.items : [],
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
