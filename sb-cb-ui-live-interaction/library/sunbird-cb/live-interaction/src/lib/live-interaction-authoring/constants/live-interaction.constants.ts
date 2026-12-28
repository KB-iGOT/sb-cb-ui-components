import { InjectionToken } from '@angular/core'
import { LiQuestionMode, LiQuestionType } from '../../live-interaction-play/models/li-question.model'

export const LI_MAX_QUESTIONS = 10
export const LI_MIN_OPTIONS = 2
export const LI_MAX_OPTIONS = 20
/**
 * MAX Character's upper limit per free-text type, as the RTS API allows it (rtsapi.limits.max-chars-by-type):
 * Open Ended 300 per answer, Word Cloud 20 per word. A new question starts at the limit.
 */
export const LI_MAX_CHARS_LIMIT: Record<'TEXT' | 'WORD_CLOUD', number> = { TEXT: 300, WORD_CLOUD: 20 }
/** MAX Character for Open Ended when none is given (Word Cloud: LI_MAX_CHARS_LIMIT.WORD_CLOUD) */
export const LI_DEFAULT_MAX_CHARS = LI_MAX_CHARS_LIMIT.TEXT
/** a Word Cloud answer is one word, with no spaces (the learner's play UI holds it to one as well) */
export const LI_MIN_WORDS = 1
export const LI_MAX_WORDS = 1
/** the allowed word count as text: '1', or '1 to 3' should the limit grow */
export const LI_WORDS_RANGE = LI_MIN_WORDS === LI_MAX_WORDS ? `${LI_MAX_WORDS}` : `${LI_MIN_WORDS} to ${LI_MAX_WORDS}`

/** MAX Character's limit (and default) for a type; 0 for the choice types, which have none */
export function liMaxCharsLimit(type: LiQuestionType): number {
  return type === 'TEXT' || type === 'WORD_CLOUD' ? LI_MAX_CHARS_LIMIT[type] : 0
}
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
/** read, update or delete of a form that is already deleted */
export const LI_ERROR_GROUP_DELETED = 'RTS_GROUP_DELETED'
/** the target session already has as many resources as it can */
export const LI_ERROR_RESOURCE_LIMIT = 'RTS_RESOURCE_LIMIT_REACHED'

export interface LiveInteractionConfig {
  /** RTS proxy base; defaults to LI_DEFAULT_API_BASE */
  apiBase?: string
  /**
   * The RTS API takes a Word Cloud question's maxWords (LI_MIN_WORDS to LI_MAX_WORDS, now 1): the editor shows Max Words and saves it. Off by
   * default: the API refuses a field it does not know, so turn it on only once it takes maxWords.
   */
  maxWords?: boolean
}

/** Optional. A host provides it only to point the Live Interaction APIs somewhere else. */
export const LIVE_INTERACTION_CONFIG = new InjectionToken<LiveInteractionConfig>('LIVE_INTERACTION_CONFIG')
