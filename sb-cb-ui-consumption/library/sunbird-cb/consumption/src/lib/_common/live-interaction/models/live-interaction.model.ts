// Live Interaction models mirror the RTS question group API, so they are sent and read as they are.
// See SESSION_TEMPLATE_RESOURCES_SPEC.md §6 and §8.

/** SINGLE = Single Choice, MULTI = Multiple Choice, TEXT = Open Ended, WORD_CLOUD = Word Cloud */
export type LiQuestionType = 'SINGLE' | 'MULTI' | 'TEXT' | 'WORD_CLOUD'

/** GRADED has correct option(s); POLL has none. Choice questions only. */
export type LiQuestionMode = 'GRADED' | 'POLL'

export interface LiOption {
  /** made by the client ('o1', 'o2', …), unique within its question */
  id: string
  text: string
  /** an image option (read returns it when set) */
  imageUrl?: string | null
}

export interface LiQuestion {
  /** the stored question's id; read and create return it, it is not sent */
  questionId?: string
  type: LiQuestionType
  /** SINGLE and MULTI only; read and create return null for the others */
  mode?: LiQuestionMode | null
  /** rich text (HTML) as the editor makes it, images included */
  text: string
  /** the question's image; read and create return null when there is none */
  questionImageUrl?: string | null
  /** SINGLE and MULTI only, 2 to 20 */
  options?: LiOption[]
  /** GRADED only: exactly 1 for SINGLE, at least 1 for MULTI */
  correctOptionIds?: string[]
  /** TEXT and WORD_CLOUD only; read and create return null for the others */
  maxChars?: number | null
  /** WORD_CLOUD only: words per answer, LI_MAX_WORDS (1); absent means 1 (sent only when LiveInteractionConfig.maxWords) */
  maxWords?: number | null
}

/** The body of create */
export interface LiQuestionGroup {
  programId: string
  sessionId: string
  /** null from the creator flow; the batch id from the Program Coordinator flow */
  batchId?: string | null
  title: string
  description?: string
  /** 1 to 10 */
  questions: LiQuestion[]
}

/** The body of update. The questions replace the whole list on the group. */
export interface LiQuestionGroupUpdate {
  /** the Offline Session the form belongs to */
  sessionId?: string
  title: string
  description?: string
  /** the updatedOn from the last create, update or read of this group */
  updatedOn?: string
  questions: LiQuestion[]
}

/** The result of create: the new group with its questions, each with its questionId */
export interface LiCreateResult {
  groupId: string
  programId: string
  sessionId?: string
  batchId?: string | null
  questionCount: number
  updatedOn: string
  questions?: LiQuestion[]
  link?: { batchId: string, rtsCode: string | null }
}

/**
 * What else readGroup may send: batchId (the batch the form is read for), only when set. The read never sends
 * sourceSessionId or sourceProgramId; those are stored on the resource, not read with.
 */
export interface LiReadExtras {
  batchId?: string | null
}

/**
 * The result of read (GET /rts/v1/program/{programId}/question-group/{groupId}?sessionId=): the form with its ACTIVE
 * questions in creation order. locked: launched in a batch of the session (it can then only be copied).
 */
export interface LiReadResult {
  groupId: string
  programId: string
  sessionId?: string
  batchId?: string | null
  title: string
  description?: string
  status?: string
  createdOn?: string
  updatedOn?: string
  locked?: boolean
  /** the run in this batch session: NOT_STARTED, LIVE, or ENDED (LAUNCH or JOIN then answers 409 RTS_RUN_ENDED) */
  liveStatus?: LiLiveStatus | string
  launchedOn?: string
  endedOn?: string
  /** why the run ended, e.g. ENDED_BY_COORDINATOR */
  endReason?: string
  questionCount: number
  questions: LiQuestion[]
}

/** read's liveStatus: the run of the form in this batch session */
export type LiLiveStatus = 'NOT_STARTED' | 'LIVE' | 'ENDED'

/**
 * The body of copy (POST /rts/v1/question-group/copy): the source form and the session to copy it into. Without a
 * title the server names it "<source title> (Copy)".
 */
export interface LiCopyRequest {
  programId: string
  sessionId: string
  groupId: string
  target: { programId: string, sessionId: string, batchId?: string | null }
  title?: string
}

/** The result of copy: as create, with the source form's id */
export interface LiCopyResult extends LiCreateResult {
  sourceGroupId: string
}

export interface LiUpdateResult {
  groupId: string
  questionCount: number
  updatedOn: string
}

/** A page of search; sent with empty filters (no organisation or created-by filter) */
export interface LiSearchRequest {
  /** 0-based */
  page?: number
  limit?: number
}

/** One row of search, and what the builder and picker hand back to the host */
export interface LiveInteractionFormSummary {
  groupId: string
  programId: string
  sessionId: string
  title: string
  createdBy: string
  createdByName: string
  /** ISO date-time */
  createdOn: string
  questionCount: number
  responseCount: number
  /** true: an update is refused with 409 RTS_GROUP_LOCKED */
  locked: boolean
}

export interface LiSearchResult {
  totalCount: number
  items: LiveInteractionFormSummary[]
}

/**
 * What the form builder is prefilled with: a form to edit (with the builder's groupId set), or a copy to
 * save as a new form (Use as Template, groupId not set).
 */
export interface LiFormValue {
  title: string
  description?: string
  /** edit only: the updatedOn from the last create, update or read of the group */
  updatedOn?: string
  /** edit only: read says the form is locked (launched in a batch); only Use as Template is offered */
  locked?: boolean
  questions: LiQuestion[]
}

/**
 * What the form builder emits once a form is saved, for the host to add or refresh its resource row; and what Use
 * Interaction hands back (action 'used'): an existing form attached as it is, with no copy made.
 */
export interface LiFormSaved {
  action: 'created' | 'updated' | 'used'
  groupId: string
  programId: string
  sessionId: string
  batchId: string | null
  title: string
  questionCount: number
  updatedOn: string
  /**
   * 'used' only: the session the form was made in, which owns it (its programId and groupId are the form's own).
   * The form is read and updated with this session.
   */
  sourceSessionId?: string | null
  /** 'used' only: the program the form was made in, which owns it */
  sourceProgramId?: string | null
}

/** The envelope every RTS response comes in */
export interface RtsResponse<T> {
  id: string
  ver: string
  ts: string
  params: { msgid: string, status: 'SUCCESSFUL' | 'FAILED' | string, err: string | null, errmsg: string | null }
  responseCode: string
  result: T
}
