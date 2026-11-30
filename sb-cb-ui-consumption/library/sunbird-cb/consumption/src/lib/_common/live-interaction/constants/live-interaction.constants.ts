import { InjectionToken } from '@angular/core'
import { LiQuestionMode, LiQuestionType } from '../models/live-interaction.model'

export const LI_MAX_QUESTIONS = 10
export const LI_MIN_OPTIONS = 2
export const LI_MAX_OPTIONS = 8
/** MAX Character for Open Ended and Word Cloud when none is given */
export const LI_DEFAULT_MAX_CHARS = 180
export const LI_DEFAULT_PAGE_SIZE = 10
/** Resource Title, which is also the form name; same limit as the session's other resource titles */
export const LI_TITLE_MAX_LENGTH = 70
export const LI_TITLE_MIN_LENGTH = 1
/** shown when the title fails the host's titlePattern and the host gives no message of its own */
export const LI_TITLE_PATTERN_ERROR = 'The title has characters that are not allowed'

/** The Question type dropdown, in menu order; the first is the default for a new question */
export const LI_QUESTION_TYPES: { value: LiQuestionType, label: string }[] = [
  { value: 'SINGLE', label: 'Single Choice' },
  { value: 'MULTI', label: 'Multiple Choice' },
  { value: 'TEXT', label: 'Open Ended' },
  { value: 'WORD_CLOUD', label: 'Word Cloud' },
]

/** Graded / Poll, for choice questions; the first is the default */
export const LI_QUESTION_MODES: { value: LiQuestionMode, label: string }[] = [
  { value: 'GRADED', label: 'Graded' },
  { value: 'POLL', label: 'Poll' },
]

/** RTS proxy path, relative like the library's other portal APIs */
export const LI_DEFAULT_API_BASE = 'apis/proxies/v8/rts/v1'

/** params.err when an update is refused because the group is locked */
export const LI_ERROR_GROUP_LOCKED = 'RTS_GROUP_LOCKED'

/** search filter for forms made by anyone in the user's organisation */
export const LI_FILTER_MY_ORG = 'MY_ORG'

export interface LiveInteractionConfig {
  /** RTS proxy base; defaults to LI_DEFAULT_API_BASE */
  apiBase?: string
  /**
   * The search filter value for Created By Me, once the backend shares it (spec Q2). Until it is set the
   * Use Existing picker offers My Organisation only.
   */
  createdByMeFilter?: string
}

/** Optional. A host provides it only to point the Live Interaction APIs somewhere else. */
export const LIVE_INTERACTION_CONFIG = new InjectionToken<LiveInteractionConfig>('LIVE_INTERACTION_CONFIG')
